//! The visitor's session: recently viewed books and the cart with undo/redo.
//!
//! Everything the visitor does arrives as an [`Event`] (ADR 0002). The page
//! keeps the events in a log; on load it hands the log to [`Session::replay`],
//! which rebuilds the state. The engine decides what is valid: the page's
//! numbers are never trusted, and prices and totals are computed here.
//!
//! - Recently viewed: an [`Lru`] of capacity 6. Viewing a book again moves it
//!   to the front.
//! - Cart: lines in insertion order. Each change is a command on a
//!   [`History`], so undo and redo are two stack moves.
//! - Orders (slice 05): checkout empties the cart into the order desk, a
//!   binary heap ([`OrderQueue`]). Serving and putting back move orders
//!   between the heap and a stack. Simulated shoppers come from a seeded
//!   generator, so a replay makes the same orders.

use serde::{Deserialize, Serialize};

use crate::catalog::Catalog;
use crate::history::History;
use crate::lru::Lru;
use crate::orders::{Draft, MAX_SIMULATE, Order, OrderLine, OrderQueue, Source};
use crate::trace::{Trace, Tracer};

/// The event format this engine writes and reads.
pub const EVENT_VERSION: u8 = 1;
/// Books kept in "recently viewed".
pub const RECENT_CAPACITY: usize = 6;
/// Most copies of one book in the cart.
pub const MAX_QTY: u32 = 99;
/// Most different books in the cart.
pub const MAX_LINES: usize = 50;

/// One thing the visitor did. `v` is the format version, so an old log stays readable.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Event {
    Viewed { v: u8, book: u32 },
    CartAdd { v: u8, book: u32, qty: u32 },
    CartSetQty { v: u8, book: u32, qty: u32 },
    CartRemove { v: u8, book: u32 },
    Undo { v: u8 },
    Redo { v: u8 },
    Checkout { v: u8, express: bool },
    Serve { v: u8 },
    Unserve { v: u8 },
    Simulate { v: u8, seed: u32, count: u32 },
}

impl Event {
    fn version(&self) -> u8 {
        match self {
            Event::Viewed { v, .. }
            | Event::CartAdd { v, .. }
            | Event::CartSetQty { v, .. }
            | Event::CartRemove { v, .. }
            | Event::Undo { v }
            | Event::Redo { v }
            | Event::Checkout { v, .. }
            | Event::Serve { v }
            | Event::Unserve { v }
            | Event::Simulate { v, .. } => *v,
        }
    }

    /// Short fixed name, used as the action in the replay trace.
    fn kind(&self) -> &'static str {
        match self {
            Event::Viewed { .. } => "viewed",
            Event::CartAdd { .. } => "cart-add",
            Event::CartSetQty { .. } => "cart-set-qty",
            Event::CartRemove { .. } => "cart-remove",
            Event::Undo { .. } => "undo",
            Event::Redo { .. } => "redo",
            Event::Checkout { .. } => "checkout",
            Event::Serve { .. } => "serve",
            Event::Unserve { .. } => "unserve",
            Event::Simulate { .. } => "simulate",
        }
    }
}

/// A cart change that can be taken back. Each keeps what undo needs.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Cmd {
    /// `before` is `None` when the add created the line.
    Add {
        book: u32,
        before: Option<u32>,
        after: u32,
    },
    SetQty {
        book: u32,
        before: u32,
        after: u32,
    },
    /// `pos` is where the line stood, so undo puts it back in the same place.
    Remove {
        book: u32,
        qty: u32,
        pos: usize,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CartLine {
    pub book: u32,
    pub qty: u32,
    pub unit_cents: u32,
    pub line_cents: u32,
}

/// A recently viewed book, for the LRU diagram.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Slot {
    pub book: u32,
    pub label: String,
}

/// What the X-ray draws for the last event.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SessionDiagram {
    /// Keys from most to least recently used, the touched one and the one pushed out.
    Lru {
        slots: Vec<Slot>,
        capacity: usize,
        touched: Option<u32>,
        evicted: Option<Slot>,
    },
    /// Both stacks, top first. `moved_to` names the stack whose top just arrived.
    Stacks {
        done: Vec<String>,
        undone: Vec<String>,
        moved_to: Option<&'static str>,
        dropped: usize,
    },
    /// The order heap as an array (slot order), the served stack (newest
    /// first) and the slots the last operation touched. `direction` is `up`
    /// when the last operation sifted an order up, `down` when it sifted one down.
    Heap {
        slots: Vec<HeapSlot>,
        served: Vec<String>,
        path: Vec<u32>,
        direction: &'static str,
    },
}

/// One slot of the order heap, for the diagram.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct HeapSlot {
    pub seq: u32,
    pub label: String,
    pub express: bool,
}

/// An order as the desk page shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct OrderView {
    pub seq: u32,
    /// "You" or "Simulated shopper N".
    pub label: String,
    pub source: Source,
    pub express: bool,
    pub total_cents: u32,
    pub item_count: u32,
    pub lines: Vec<OrderLine>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SessionView {
    pub cart: Vec<CartLine>,
    pub item_count: u32,
    pub subtotal_cents: u32,
    /// Book indices, most recent first.
    pub recent: Vec<u32>,
    pub can_undo: bool,
    pub can_redo: bool,
    /// What undo would take back, like "Remove The Iliad".
    pub undo_label: Option<String>,
    pub redo_label: Option<String>,
    /// Waiting orders in serve order (express first, then oldest first).
    pub waiting: Vec<OrderView>,
    /// Served orders, newest on top.
    pub served: Vec<OrderView>,
    /// The number the next order gets; the last order placed is one less.
    pub next_order: u32,
    /// Steps the naive sorted list needed for the last operation.
    pub naive_steps: u32,
    /// Events that rebuild every order and the served stack. Compaction keeps them.
    pub order_events: Vec<Event>,
    pub trace: Trace,
    pub diagram: SessionDiagram,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ReplayReport {
    pub applied: u32,
    pub skipped: u32,
    pub view: SessionView,
}

/// The visitor's state.
#[derive(Debug, Clone)]
pub struct Session {
    recent: Lru<u32, ()>,
    cart: Vec<(u32, u32)>,
    history: History<Cmd>,
    queue: OrderQueue,
    /// The order events that were accepted, with the lines each checkout took.
    journal: Vec<Journal>,
}

/// An accepted order event. A checkout keeps its lines because the cart events
/// that made them are not kept when the log is compacted.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Journal {
    Checkout {
        express: bool,
        lines: Vec<(u32, u32)>,
    },
    Simulate {
        seed: u32,
        count: u32,
    },
    Serve,
    Unserve,
}

impl Default for Session {
    fn default() -> Self {
        Self::new()
    }
}

impl Session {
    pub fn new() -> Self {
        Self {
            recent: Lru::new(RECENT_CAPACITY),
            cart: Vec::new(),
            history: History::new(),
            queue: OrderQueue::new(),
            journal: Vec::new(),
        }
    }

    /// Every order placed so far, oldest first.
    pub fn orders(&self) -> &[Order] {
        self.queue.all()
    }

    /// Every basket placed so far, visitor and simulated, oldest first, as
    /// lists of book indices. The co-purchase graph is built from these.
    pub fn baskets(&self) -> Vec<Vec<u32>> {
        self.queue
            .all()
            .iter()
            .map(|o| o.lines.iter().map(|l| l.book).collect())
            .collect()
    }

    /// Apply one event. An invalid event returns an error and changes nothing.
    pub fn apply(&mut self, catalog: &Catalog, event: Event) -> Result<SessionView, String> {
        self.step(catalog, &event)
    }

    /// Rebuild the state from a log: start empty, apply each event in order and
    /// skip the ones that are invalid.
    pub fn replay(&mut self, catalog: &Catalog, events: Vec<Event>) -> ReplayReport {
        *self = Self::new();
        let mut trace = Trace::new("event log", "replay");
        let (mut applied, mut skipped) = (0u32, 0u32);
        for (i, event) in events.iter().enumerate() {
            match self.step(catalog, event) {
                Ok(_) => {
                    applied += 1;
                    trace.step(i as u32, event.kind(), || describe(catalog, event));
                }
                Err(_) => {
                    skipped += 1;
                    trace.step(i as u32, "skipped", || describe(catalog, event));
                }
            }
        }
        let diagram = self.stacks_diagram(catalog, None, 0);
        ReplayReport {
            applied,
            skipped,
            view: self.view(catalog, trace, diagram),
        }
    }

    /// The current state with an empty trace.
    pub fn snapshot(&self, catalog: &Catalog) -> SessionView {
        let trace = Trace::new("undo stack", "view");
        self.view(catalog, trace, self.stacks_diagram(catalog, None, 0))
    }

    fn step(&mut self, catalog: &Catalog, event: &Event) -> Result<SessionView, String> {
        if event.version() != EVENT_VERSION {
            return Err(format!("unknown event version {}", event.version()));
        }
        match *event {
            Event::Viewed { book, .. } => {
                check_book(catalog, book)?;
                let mut trace = Trace::new("lru", "view");
                let evicted = self.recent.put(book, (), &mut trace).map(|(key, ())| Slot {
                    book: key,
                    label: title(catalog, key),
                });
                let diagram = SessionDiagram::Lru {
                    slots: self.lru_slots(catalog),
                    capacity: RECENT_CAPACITY,
                    touched: Some(book),
                    evicted,
                };
                Ok(self.view(catalog, trace, diagram))
            }
            Event::CartAdd { book, qty, .. } => {
                check_book(catalog, book)?;
                check_qty(qty)?;
                let cmd = match self.line(book) {
                    Some(i) => {
                        let before = self.cart[i].1;
                        let after = (before + qty).min(MAX_QTY);
                        // Already at the limit: nothing to record.
                        (after != before).then_some(Cmd::Add {
                            book,
                            before: Some(before),
                            after,
                        })
                    }
                    None => {
                        if self.cart.len() >= MAX_LINES {
                            return Err(format!("the cart holds at most {MAX_LINES} books"));
                        }
                        Some(Cmd::Add {
                            book,
                            before: None,
                            after: qty,
                        })
                    }
                };
                Ok(self.run(catalog, cmd, Trace::new("undo stack", "add")))
            }
            Event::CartSetQty { book, qty, .. } => {
                check_book(catalog, book)?;
                check_qty(qty)?;
                let Some(i) = self.line(book) else {
                    return Err("that book is not in the cart".to_string());
                };
                let before = self.cart[i].1;
                let cmd = (before != qty).then_some(Cmd::SetQty {
                    book,
                    before,
                    after: qty,
                });
                Ok(self.run(catalog, cmd, Trace::new("undo stack", "set qty")))
            }
            Event::CartRemove { book, .. } => {
                check_book(catalog, book)?;
                let Some(pos) = self.line(book) else {
                    return Err("that book is not in the cart".to_string());
                };
                let cmd = Some(Cmd::Remove {
                    book,
                    qty: self.cart[pos].1,
                    pos,
                });
                Ok(self.run(catalog, cmd, Trace::new("undo stack", "remove")))
            }
            Event::Undo { .. } => {
                let mut trace = Trace::new("undo stack", "undo");
                let moved = self.history.undo(&mut trace);
                if let Some(cmd) = &moved {
                    self.change(cmd, false);
                }
                let diagram = self.stacks_diagram(catalog, moved.and(Some("undone")), 0);
                Ok(self.view(catalog, trace, diagram))
            }
            Event::Redo { .. } => {
                let mut trace = Trace::new("undo stack", "redo");
                let moved = self.history.redo(&mut trace);
                if let Some(cmd) = &moved {
                    self.change(cmd, true);
                }
                let diagram = self.stacks_diagram(catalog, moved.and(Some("done")), 0);
                Ok(self.view(catalog, trace, diagram))
            }
            Event::Checkout { express, .. } => {
                if self.cart.is_empty() {
                    return Err("your cart is empty".to_string());
                }
                let lines = self.cart.clone();
                let draft = self.draft(catalog, &lines, express, Source::Visitor);
                let mut trace = Trace::new("heap", "checkout");
                let before = self.queue.naive_total();
                self.queue.place(draft, &mut trace)?;
                // The order took the whole cart, and the undo history with it.
                self.cart.clear();
                self.history.clear();
                self.journal.push(Journal::Checkout { express, lines });
                Ok(self.order_view(catalog, trace, "up", before))
            }
            Event::Serve { .. } => {
                let mut trace = Trace::new("heap", "serve");
                let before = self.queue.naive_total();
                if self.queue.serve(&mut trace).is_some() {
                    self.journal.push(Journal::Serve);
                }
                Ok(self.order_view(catalog, trace, "down", before))
            }
            Event::Unserve { .. } => {
                let mut trace = Trace::new("heap", "put back");
                let before = self.queue.naive_total();
                if self.queue.put_back(&mut trace)?.is_some() {
                    self.journal.push(Journal::Unserve);
                }
                Ok(self.order_view(catalog, trace, "up", before))
            }
            Event::Simulate { seed, count, .. } => {
                if !(1..=MAX_SIMULATE).contains(&count) {
                    return Err(format!(
                        "simulate 1 to {MAX_SIMULATE} shoppers, not {count}"
                    ));
                }
                if catalog.is_empty() {
                    return Err("the catalog is empty".to_string());
                }
                self.queue.check_room(count as usize)?;
                let mut trace = Trace::new("heap", "simulate");
                let before = self.queue.naive_total();
                let mut rng = Rng::new(seed);
                for _ in 0..count {
                    let (express, lines) = random_basket(&mut rng, catalog.len() as u32);
                    let draft = self.draft(catalog, &lines, express, Source::Simulated);
                    self.queue.place(draft, &mut trace)?;
                }
                self.journal.push(Journal::Simulate { seed, count });
                Ok(self.order_view(catalog, trace, "up", before))
            }
        }
    }

    /// An order from `(book, qty)` lines. Prices come from the catalog.
    fn draft(
        &self,
        catalog: &Catalog,
        lines: &[(u32, u32)],
        express: bool,
        source: Source,
    ) -> Draft {
        let total_cents = lines
            .iter()
            .filter_map(|&(book, qty)| Some(catalog.get(book)?.price_cents * qty))
            .sum();
        Draft {
            lines: lines
                .iter()
                .map(|&(book, qty)| OrderLine { book, qty })
                .collect(),
            total_cents,
            express,
            source,
        }
    }

    /// The view after an order operation, with the heap diagram.
    fn order_view(
        &self,
        catalog: &Catalog,
        trace: Trace,
        direction: &'static str,
        naive_before: u64,
    ) -> SessionView {
        let mut path: Vec<u32> = Vec::new();
        for step in &trace.steps {
            let heap_step = matches!(step.action, "place" | "compare" | "swap" | "move-last");
            if heap_step && !path.contains(&step.node) {
                path.push(step.node);
            }
        }
        let slots = self
            .queue
            .heap_slots()
            .into_iter()
            .filter_map(|seq| {
                let o = self.queue.order(seq)?;
                Some(HeapSlot {
                    seq,
                    label: format!("#{seq}"),
                    express: o.express,
                })
            })
            .collect();
        let served = self
            .queue
            .served()
            .into_iter()
            .map(|seq| format!("#{seq}"))
            .collect();
        let diagram = SessionDiagram::Heap {
            slots,
            served,
            path,
            direction,
        };
        let mut view = self.view(catalog, trace, diagram);
        view.naive_steps = (self.queue.naive_total() - naive_before).min(u32::MAX as u64) as u32;
        view
    }

    /// The order events that rebuild every order and the served stack: each
    /// checkout gets the cart lines it took, so no cart history is needed.
    fn order_events(&self) -> Vec<Event> {
        let v = EVENT_VERSION;
        let mut out = Vec::new();
        for item in &self.journal {
            match item {
                Journal::Checkout { express, lines } => {
                    out.extend(
                        lines
                            .iter()
                            .map(|&(book, qty)| Event::CartAdd { v, book, qty }),
                    );
                    out.push(Event::Checkout {
                        v,
                        express: *express,
                    });
                }
                Journal::Simulate { seed, count } => out.push(Event::Simulate {
                    v,
                    seed: *seed,
                    count: *count,
                }),
                Journal::Serve => out.push(Event::Serve { v }),
                Journal::Unserve => out.push(Event::Unserve { v }),
            }
        }
        out
    }

    fn order_row(order: &Order) -> OrderView {
        OrderView {
            seq: order.seq,
            label: order.label(),
            source: order.source,
            express: order.express,
            total_cents: order.total_cents,
            item_count: order.lines.iter().map(|l| l.qty).sum(),
            lines: order.lines.clone(),
        }
    }

    /// Do a cart command (if there is one) and record it for undo. A `None`
    /// command is a request that changes nothing, such as setting the quantity it already has.
    fn run(&mut self, catalog: &Catalog, cmd: Option<Cmd>, mut trace: Trace) -> SessionView {
        let mut moved_to = None;
        let mut dropped = 0;
        if let Some(cmd) = cmd {
            self.change(&cmd, true);
            dropped = self.history.undone().len();
            self.history.record(cmd, &mut trace);
            moved_to = Some("done");
        }
        let diagram = self.stacks_diagram(catalog, moved_to, dropped);
        self.view(catalog, trace, diagram)
    }

    /// Carry a command out (`forward`) or take it back. Undo and redo run in
    /// last-in first-out order, so the cart is always as the command expects.
    fn change(&mut self, cmd: &Cmd, forward: bool) {
        match *cmd {
            Cmd::Add {
                book,
                before,
                after,
            } => match (forward, before) {
                (true, None) => self.cart.push((book, after)),
                (true, Some(_)) => self.set_qty(book, after),
                (false, None) => self.cart.retain(|l| l.0 != book),
                (false, Some(old)) => self.set_qty(book, old),
            },
            Cmd::SetQty {
                book,
                before,
                after,
            } => self.set_qty(book, if forward { after } else { before }),
            Cmd::Remove { book, qty, pos } => {
                if forward {
                    self.cart.retain(|l| l.0 != book);
                } else {
                    self.cart.insert(pos.min(self.cart.len()), (book, qty));
                }
            }
        }
    }

    fn set_qty(&mut self, book: u32, qty: u32) {
        if let Some(i) = self.line(book) {
            self.cart[i].1 = qty;
        }
    }

    fn line(&self, book: u32) -> Option<usize> {
        self.cart.iter().position(|l| l.0 == book)
    }

    fn lru_slots(&self, catalog: &Catalog) -> Vec<Slot> {
        self.recent
            .keys_mru()
            .into_iter()
            .map(|book| Slot {
                book,
                label: title(catalog, book),
            })
            .collect()
    }

    fn stacks_diagram(
        &self,
        catalog: &Catalog,
        moved_to: Option<&'static str>,
        dropped: usize,
    ) -> SessionDiagram {
        SessionDiagram::Stacks {
            done: self
                .history
                .done()
                .iter()
                .map(|c| label(catalog, c))
                .collect(),
            undone: self
                .history
                .undone()
                .iter()
                .map(|c| label(catalog, c))
                .collect(),
            moved_to,
            dropped,
        }
    }

    fn rows(&self, seqs: Vec<u32>) -> Vec<OrderView> {
        seqs.into_iter()
            .filter_map(|seq| self.queue.order(seq).map(Self::order_row))
            .collect()
    }

    fn view(&self, catalog: &Catalog, trace: Trace, diagram: SessionDiagram) -> SessionView {
        let cart: Vec<CartLine> = self
            .cart
            .iter()
            .filter_map(|&(book, qty)| {
                let unit_cents = catalog.get(book)?.price_cents;
                Some(CartLine {
                    book,
                    qty,
                    unit_cents,
                    line_cents: unit_cents * qty,
                })
            })
            .collect();
        SessionView {
            item_count: cart.iter().map(|l| l.qty).sum(),
            subtotal_cents: cart.iter().map(|l| l.line_cents).sum(),
            cart,
            recent: self.recent.keys_mru(),
            can_undo: self.history.can_undo(),
            can_redo: self.history.can_redo(),
            undo_label: self.history.done().peek().map(|c| label(catalog, c)),
            redo_label: self.history.undone().peek().map(|c| label(catalog, c)),
            waiting: self.rows(self.queue.waiting()),
            served: self.rows(self.queue.served()),
            next_order: self.queue.next_seq(),
            naive_steps: 0,
            order_events: self.order_events(),
            trace,
            diagram,
        }
    }
}

fn check_book(catalog: &Catalog, book: u32) -> Result<(), String> {
    catalog
        .get(book)
        .map(|_| ())
        .ok_or_else(|| format!("no book with index {book}"))
}

fn check_qty(qty: u32) -> Result<(), String> {
    if (1..=MAX_QTY).contains(&qty) {
        Ok(())
    } else {
        Err(format!("quantity must be 1 to {MAX_QTY}, not {qty}"))
    }
}

fn title(catalog: &Catalog, book: u32) -> String {
    catalog
        .get(book)
        .map_or_else(|| format!("book {book}"), |b| b.title.clone())
}

/// The name of a command, as the undo button and the stack diagram show it.
fn label(catalog: &Catalog, cmd: &Cmd) -> String {
    match *cmd {
        Cmd::Add { book, .. } => format!("Add {}", title(catalog, book)),
        Cmd::SetQty { book, after, .. } => {
            format!("Change {} to {after}", title(catalog, book))
        }
        Cmd::Remove { book, .. } => format!("Remove {}", title(catalog, book)),
    }
}

/// One line about an event, for the replay trace.
fn describe(catalog: &Catalog, event: &Event) -> String {
    match *event {
        Event::Viewed { book, .. } | Event::CartRemove { book, .. } => title(catalog, book),
        Event::CartAdd { book, qty, .. } | Event::CartSetQty { book, qty, .. } => {
            format!("{} x{qty}", title(catalog, book))
        }
        Event::Undo { .. } | Event::Redo { .. } | Event::Serve { .. } | Event::Unserve { .. } => {
            String::new()
        }
        Event::Checkout { express, .. } => if express { "express" } else { "standard" }.to_string(),
        Event::Simulate { seed, count, .. } => format!("seed {seed}, {count} shoppers"),
    }
}

/// A small seeded random number generator (splitmix64). The same seed always
/// gives the same numbers, which is what makes a replay repeat the same orders.
struct Rng(u64);

impl Rng {
    fn new(seed: u32) -> Self {
        Self(u64::from(seed))
    }

    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// A number in `0..n` (`n` above 0).
    fn below(&mut self, n: u32) -> u32 {
        (self.next() % u64::from(n)) as u32
    }
}

/// One simulated basket: 1 to 4 different books, 1 to 3 copies each, and
/// about one in four is express.
fn random_basket(rng: &mut Rng, books: u32) -> (bool, Vec<(u32, u32)>) {
    let express = rng.below(4) == 0;
    let wanted = (1 + rng.below(4)).min(books);
    let mut lines: Vec<(u32, u32)> = Vec::new();
    while (lines.len() as u32) < wanted {
        let book = rng.below(books);
        if lines.iter().all(|l| l.0 != book) {
            lines.push((book, 1 + rng.below(3)));
        }
    }
    (express, lines)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::CATALOG_JSON;
    use proptest::prelude::*;
    use std::collections::VecDeque;

    fn catalog() -> Catalog {
        Catalog::from_json(CATALOG_JSON).unwrap()
    }

    fn view(book: u32) -> Event {
        Event::Viewed { v: 1, book }
    }
    fn add(book: u32, qty: u32) -> Event {
        Event::CartAdd { v: 1, book, qty }
    }
    fn set(book: u32, qty: u32) -> Event {
        Event::CartSetQty { v: 1, book, qty }
    }
    fn remove(book: u32) -> Event {
        Event::CartRemove { v: 1, book }
    }
    const UNDO: Event = Event::Undo { v: 1 };
    const REDO: Event = Event::Redo { v: 1 };

    fn lines(s: &SessionView) -> Vec<(u32, u32)> {
        s.cart.iter().map(|l| (l.book, l.qty)).collect()
    }

    #[test]
    fn engine_computes_prices_and_subtotal() {
        let c = catalog();
        let mut s = Session::new();
        s.apply(&c, add(0, 2)).unwrap();
        let v = s.apply(&c, add(1, 1)).unwrap();
        let (p0, p1) = (c.get(0).unwrap().price_cents, c.get(1).unwrap().price_cents);
        assert_eq!(v.cart[0].line_cents, 2 * p0);
        assert_eq!(v.subtotal_cents, 2 * p0 + p1);
        assert_eq!(v.item_count, 3);
    }

    #[test]
    fn add_merges_into_an_existing_line_and_caps_at_99() {
        let c = catalog();
        let mut s = Session::new();
        s.apply(&c, add(3, 60)).unwrap();
        let v = s.apply(&c, add(3, 60)).unwrap();
        assert_eq!(lines(&v), [(3, 99)]);
        // At the limit already: not an error, and nothing new to undo.
        let v = s.apply(&c, add(3, 5)).unwrap();
        assert_eq!(lines(&v), [(3, 99)]);
        assert!(v.trace.is_empty());
        let v = s.apply(&c, UNDO).unwrap();
        assert_eq!(lines(&v), [(3, 60)]);
    }

    #[test]
    fn invalid_events_are_errors_and_change_nothing() {
        let c = catalog();
        let mut s = Session::new();
        s.apply(&c, add(0, 1)).unwrap();
        s.apply(&c, view(0)).unwrap();
        let before = s.snapshot(&c);
        let bad = [
            view(9999),
            add(9999, 1),
            add(0, 0),
            add(0, 100),
            set(0, 0),
            set(0, 100),
            set(1, 2),
            remove(1),
            remove(9999),
            Event::Undo { v: 2 },
            Event::Viewed { v: 0, book: 0 },
        ];
        for e in bad {
            assert!(s.apply(&c, e.clone()).is_err(), "{e:?} should be rejected");
            assert_eq!(s.snapshot(&c), before, "{e:?} changed the state");
        }
    }

    #[test]
    fn cart_holds_at_most_50_lines() {
        let c = catalog();
        let mut s = Session::new();
        for b in 0..50 {
            s.apply(&c, add(b, 1)).unwrap();
        }
        assert!(s.apply(&c, add(50, 1)).is_err());
        // An existing line can still grow.
        s.apply(&c, add(0, 1)).unwrap();
        // Removing one makes room, and undo of that remove fits again.
        s.apply(&c, remove(7)).unwrap();
        s.apply(&c, add(50, 1)).unwrap();
        assert_eq!(s.snapshot(&c).cart.len(), 50);
    }

    #[test]
    fn remove_then_undo_restores_the_line_in_place_and_labels_name_the_action() {
        let c = catalog();
        let iliad = c
            .books()
            .iter()
            .find(|b| b.title == "The Iliad")
            .unwrap()
            .index;
        let mut s = Session::new();
        s.apply(&c, add(5, 1)).unwrap();
        s.apply(&c, add(iliad, 3)).unwrap();
        s.apply(&c, add(9, 1)).unwrap();
        let v = s.apply(&c, remove(iliad)).unwrap();
        assert_eq!(lines(&v), [(5, 1), (9, 1)]);
        assert_eq!(v.undo_label.as_deref(), Some("Remove The Iliad"));
        assert!(v.can_undo && !v.can_redo);
        let v = s.apply(&c, UNDO).unwrap();
        assert_eq!(lines(&v), [(5, 1), (iliad, 3), (9, 1)]);
        assert_eq!(v.redo_label.as_deref(), Some("Remove The Iliad"));
        assert_eq!(
            v.undo_label.as_deref(),
            Some(&*format!("Add {}", c.get(9).unwrap().title))
        );
        let v = s.apply(&c, REDO).unwrap();
        assert_eq!(lines(&v), [(5, 1), (9, 1)]);
    }

    #[test]
    fn a_new_command_clears_redo_and_empty_undo_redo_are_no_ops() {
        let c = catalog();
        let mut s = Session::new();
        let v = s.apply(&c, UNDO).unwrap();
        assert!(!v.can_undo && !v.can_redo && v.trace.is_empty());
        let v = s.apply(&c, REDO).unwrap();
        assert!(v.cart.is_empty() && v.trace.is_empty());
        s.apply(&c, add(1, 1)).unwrap();
        s.apply(&c, UNDO).unwrap();
        assert!(s.snapshot(&c).can_redo);
        let v = s.apply(&c, add(2, 1)).unwrap();
        assert!(!v.can_redo);
        assert_eq!(v.trace.actions(), ["push", "clear-redo"]);
    }

    #[test]
    fn setting_the_same_quantity_records_nothing() {
        let c = catalog();
        let mut s = Session::new();
        s.apply(&c, add(1, 2)).unwrap();
        let v = s.apply(&c, set(1, 2)).unwrap();
        assert!(v.trace.is_empty());
        let v = s.apply(&c, set(1, 5)).unwrap();
        assert_eq!(
            v.undo_label.as_deref(),
            Some(&*format!("Change {} to 5", c.get(1).unwrap().title))
        );
        assert_eq!(lines(&s.apply(&c, UNDO).unwrap()), [(1, 2)]);
    }

    #[test]
    fn recently_viewed_keeps_six_and_moves_a_repeat_to_the_front() {
        let c = catalog();
        let mut s = Session::new();
        for b in 0..6 {
            s.apply(&c, view(b)).unwrap();
        }
        let v = s.apply(&c, view(2)).unwrap();
        assert_eq!(v.recent, [2, 5, 4, 3, 1, 0]);
        assert_eq!(v.trace.actions(), ["update", "move-to-front"]);
        let v = s.apply(&c, view(9)).unwrap();
        assert_eq!(v.recent, [9, 2, 5, 4, 3, 1]);
        match v.diagram {
            SessionDiagram::Lru {
                touched, evicted, ..
            } => {
                assert_eq!(touched, Some(9));
                assert_eq!(evicted.map(|e| e.book), Some(0));
            }
            _ => panic!("expected the lru diagram"),
        }
    }

    #[test]
    fn stacks_diagram_lists_top_first_and_marks_the_moved_item() {
        let c = catalog();
        let mut s = Session::new();
        s.apply(&c, add(0, 1)).unwrap();
        s.apply(&c, add(1, 1)).unwrap();
        let v = s.apply(&c, UNDO).unwrap();
        let SessionDiagram::Stacks {
            done,
            undone,
            moved_to,
            ..
        } = v.diagram
        else {
            panic!("expected the stacks diagram");
        };
        assert_eq!(done, [format!("Add {}", c.get(0).unwrap().title)]);
        assert_eq!(undone, [format!("Add {}", c.get(1).unwrap().title)]);
        assert_eq!(moved_to, Some("undone"));
        assert_eq!(v.trace.actions(), ["pop", "push"]);
    }

    #[test]
    fn replay_rebuilds_state_and_skips_invalid_events() {
        let c = catalog();
        let events = vec![
            view(1),
            add(2, 2),
            add(9999, 1),
            Event::Undo { v: 7 },
            set(2, 4),
            view(3),
        ];
        let mut s = Session::new();
        // Stale state from before the replay must be dropped.
        s.apply(&c, add(8, 1)).unwrap();
        let r = s.replay(&c, events);
        assert_eq!((r.applied, r.skipped), (4, 2));
        assert_eq!(lines(&r.view), [(2, 4)]);
        assert_eq!(r.view.recent, [3, 1]);
        assert_eq!(r.view.trace.structure, "event log");
        assert_eq!(r.view.trace.len(), 6);
        assert_eq!(r.view.trace.steps[2].action, "skipped");
    }

    #[test]
    fn events_are_tagged_json_with_a_version() {
        let e: Event =
            serde_json::from_str(r#"{"type":"cart_add","v":1,"book":3,"qty":2}"#).unwrap();
        assert_eq!(e, add(3, 2));
        assert_eq!(
            serde_json::to_string(&UNDO).unwrap(),
            r#"{"type":"undo","v":1}"#
        );
        assert!(
            serde_json::from_str::<Event>(r#"{"type":"cart_add","v":1,"book":-1,"qty":2}"#)
                .is_err()
        );
        assert!(serde_json::from_str::<Event>(r#"{"type":"nope","v":1}"#).is_err());
    }

    // ---- order desk ----

    fn checkout(express: bool) -> Event {
        Event::Checkout { v: 1, express }
    }
    const SERVE: Event = Event::Serve { v: 1 };
    const UNSERVE: Event = Event::Unserve { v: 1 };
    fn simulate(seed: u32, count: u32) -> Event {
        Event::Simulate { v: 1, seed, count }
    }

    fn seqs(rows: &[OrderView]) -> Vec<u32> {
        rows.iter().map(|o| o.seq).collect()
    }

    /// What the page does when it compacts: recent books, the order events, then the cart.
    fn compacted(v: &SessionView) -> Vec<Event> {
        let mut out: Vec<Event> = v
            .recent
            .iter()
            .rev()
            .map(|&book| Event::Viewed { v: 1, book })
            .collect();
        out.extend(v.order_events.clone());
        out.extend(v.cart.iter().map(|l| Event::CartAdd {
            v: 1,
            book: l.book,
            qty: l.qty,
        }));
        out
    }

    #[test]
    fn checkout_takes_the_cart_and_the_undo_history() {
        let c = catalog();
        let mut s = Session::new();
        assert!(s.apply(&c, checkout(false)).is_err(), "empty cart");
        s.apply(&c, add(0, 2)).unwrap();
        s.apply(&c, add(1, 1)).unwrap();
        let v = s.apply(&c, checkout(false)).unwrap();
        let (p0, p1) = (c.get(0).unwrap().price_cents, c.get(1).unwrap().price_cents);
        assert!(v.cart.is_empty() && !v.can_undo && !v.can_redo);
        assert_eq!(v.next_order, 2);
        assert_eq!(v.waiting.len(), 1);
        let o = &v.waiting[0];
        assert_eq!((o.seq, o.label.as_str(), o.express), (1, "You", false));
        assert_eq!(o.total_cents, 2 * p0 + p1);
        assert_eq!(o.item_count, 3);
        assert_eq!(v.trace.actions(), ["place"]);
        assert!(matches!(v.diagram, SessionDiagram::Heap { .. }));
        // Nothing left to undo, and the cart is empty again.
        assert!(s.apply(&c, checkout(true)).is_err());
    }

    #[test]
    fn express_is_served_before_standard_and_oldest_first() {
        let c = catalog();
        let mut s = Session::new();
        for express in [false, false, true, false, true] {
            s.apply(&c, add(0, 1)).unwrap();
            s.apply(&c, checkout(express)).unwrap();
        }
        let v = s.snapshot(&c);
        assert_eq!(seqs(&v.waiting), [3, 5, 1, 2, 4]);
        let v = s.apply(&c, SERVE).unwrap();
        assert_eq!(seqs(&v.served), [3]);
        assert_eq!(seqs(&v.waiting), [5, 1, 2, 4]);
        let v = s.apply(&c, SERVE).unwrap();
        assert_eq!(seqs(&v.served), [5, 3]);
        let v = s.apply(&c, UNSERVE).unwrap();
        assert_eq!(seqs(&v.served), [3]);
        assert_eq!(seqs(&v.waiting), [5, 1, 2, 4]);
        assert!(v.trace.actions().starts_with(&["stack-pop"]));
        let SessionDiagram::Heap {
            slots,
            served,
            direction,
            ..
        } = v.diagram
        else {
            panic!("expected the heap diagram");
        };
        assert_eq!(slots.len(), 4);
        assert_eq!(served, ["#3"]);
        assert_eq!(direction, "up");
    }

    #[test]
    fn serve_and_put_back_with_nothing_to_do_change_nothing() {
        let c = catalog();
        let mut s = Session::new();
        for e in [SERVE, UNSERVE] {
            let v = s.apply(&c, e).unwrap();
            assert!(v.trace.is_empty() && v.waiting.is_empty() && v.served.is_empty());
            assert!(v.order_events.is_empty());
        }
    }

    #[test]
    fn simulate_is_seeded_labelled_and_checked() {
        let c = catalog();
        let mut a = Session::new();
        let mut b = Session::new();
        let va = a.apply(&c, simulate(7, 5)).unwrap();
        b.apply(&c, simulate(8, 5)).unwrap();
        let vb = b.apply(&c, simulate(7, 5)).unwrap();
        assert_eq!(va.waiting.len(), 5);
        let labels: Vec<&str> = va.waiting.iter().map(|o| o.label.as_str()).collect();
        assert!(labels.iter().all(|l| l.starts_with("Simulated shopper ")));
        assert!(va.waiting.iter().all(|o| o.source == Source::Simulated));
        // The same seed makes the same baskets, whatever came before.
        let basket = |v: &SessionView, seq_from: u32| -> Vec<(Vec<OrderLine>, bool)> {
            v.waiting
                .iter()
                .filter(|o| o.seq >= seq_from)
                .map(|o| (o.lines.clone(), o.express))
                .collect::<Vec<_>>()
        };
        let mut first = basket(&va, 1);
        let mut second = basket(&vb, 6);
        first.sort_by_key(|x| format!("{x:?}"));
        second.sort_by_key(|x| format!("{x:?}"));
        assert_eq!(first, second);
        for o in &va.waiting {
            let total: u32 = o
                .lines
                .iter()
                .map(|l| c.get(l.book).unwrap().price_cents * l.qty)
                .sum();
            assert_eq!(total, o.total_cents);
            assert!((1..=4).contains(&o.lines.len()));
            assert!(o.lines.iter().all(|l| (1..=3).contains(&l.qty)));
        }
        // Shopper numbers keep counting.
        let v = a.apply(&c, simulate(1, 2)).unwrap();
        assert!(v.waiting.iter().any(|o| o.label == "Simulated shopper 7"));
    }

    #[test]
    fn hostile_simulate_and_a_full_desk_are_errors_that_change_nothing() {
        let c = catalog();
        let mut s = Session::new();
        s.apply(&c, add(0, 1)).unwrap();
        for count in [0, 21, 999, u32::MAX] {
            assert!(s.apply(&c, simulate(1, count)).is_err());
        }
        for _ in 0..25 {
            s.apply(&c, simulate(3, 20)).unwrap();
        }
        let before = s.snapshot(&c);
        assert_eq!(before.waiting.len(), 500);
        for e in [simulate(1, 1), checkout(true)] {
            assert!(s.apply(&c, e).is_err());
            assert_eq!(s.snapshot(&c), before);
        }
        assert_eq!(before.cart.len(), 1, "a refused checkout keeps the cart");
        // Serving frees room, but a put back into a full desk is refused.
        s.apply(&c, SERVE).unwrap();
        s.apply(&c, simulate(1, 1)).unwrap();
        let before = s.snapshot(&c);
        assert!(s.apply(&c, UNSERVE).is_err());
        assert_eq!(s.snapshot(&c), before);
    }

    #[test]
    fn baskets_list_every_order_as_book_indices() {
        let c = catalog();
        let mut s = Session::new();
        s.apply(&c, add(4, 2)).unwrap();
        s.apply(&c, add(9, 1)).unwrap();
        s.apply(&c, checkout(true)).unwrap();
        s.apply(&c, simulate(5, 3)).unwrap();
        s.apply(&c, SERVE).unwrap();
        let baskets = s.baskets();
        assert_eq!(baskets.len(), 4);
        assert_eq!(baskets[0], [4, 9]);
        assert!(baskets.iter().all(|b| !b.is_empty()));
    }

    #[test]
    fn a_compacted_log_replays_to_the_same_queue_and_served_list() {
        let c = catalog();
        let events = vec![
            view(3),
            add(1, 2),
            add(2, 1),
            checkout(false),
            simulate(11, 6),
            add(5, 1),
            set(5, 3),
            checkout(true),
            SERVE,
            SERVE,
            UNSERVE,
            add(7, 1),
            checkout(false),
            SERVE,
            view(8),
            add(9, 2),
        ];
        let mut s = Session::new();
        let report = s.replay(&c, events);
        assert_eq!(report.skipped, 0);
        let want = s.snapshot(&c);
        assert!(!want.served.is_empty() && !want.waiting.is_empty());

        let log = compacted(&want);
        assert!(log.len() < 30);
        let mut t = Session::new();
        let got = t.replay(&c, log);
        assert_eq!(got.skipped, 0);
        let got = t.snapshot(&c);
        assert_eq!(got.waiting, want.waiting);
        assert_eq!(got.served, want.served);
        assert_eq!(got.next_order, want.next_order);
        assert_eq!(got.order_events, want.order_events);
        assert_eq!(got.cart, want.cart);
        assert_eq!(got.recent, want.recent);
        assert_eq!(t.baskets(), s.baskets());
    }

    #[test]
    fn order_events_are_tagged_json() {
        let e: Event =
            serde_json::from_str(r#"{"type":"simulate","v":1,"seed":4294967295,"count":20}"#)
                .unwrap();
        assert_eq!(e, simulate(u32::MAX, 20));
        assert_eq!(
            serde_json::to_string(&checkout(true)).unwrap(),
            r#"{"type":"checkout","v":1,"express":true}"#
        );
        assert!(
            serde_json::from_str::<Event>(r#"{"type":"simulate","v":1,"seed":1,"count":-3}"#)
                .is_err()
        );
        assert!(
            serde_json::from_str::<Event>(r#"{"type":"checkout","v":1,"express":"yes"}"#).is_err()
        );
    }

    // ---- property tests ----

    /// Cart and order events, a few of them invalid.
    fn desk_event_strategy() -> impl Strategy<Value = Event> {
        prop_oneof![
            6 => (0u32..8, 1u32..4).prop_map(|(book, qty)| Event::CartAdd { v: 1, book, qty }),
            1 => (0u32..8).prop_map(|book| Event::CartRemove { v: 1, book }),
            1 => Just(Event::Undo { v: 1 }),
            1 => (0u32..12).prop_map(|book| Event::Viewed { v: 1, book }),
            4 => any::<bool>().prop_map(|express| Event::Checkout { v: 1, express }),
            4 => Just(Event::Serve { v: 1 }),
            2 => Just(Event::Unserve { v: 1 }),
            2 => (any::<u32>(), prop_oneof![8 => 1u32..=20, 1 => 21u32..100, 1 => Just(0u32)])
                .prop_map(|(seed, count)| Event::Simulate { v: 1, seed, count }),
        ]
    }

    // ---- property tests ----

    /// Mostly valid events over a few books, with some out-of-range values.
    fn event_strategy() -> impl Strategy<Value = Event> {
        let book = prop_oneof![8 => 0u32..6, 1 => 6u32..60, 1 => 150u32..260];
        let qty = prop_oneof![8 => 1u32..8, 1 => 8u32..100, 1 => 100u32..200, 1 => Just(0u32)];
        let v = prop_oneof![30 => Just(1u8), 1 => Just(2u8)];
        prop_oneof![
            4 => (v.clone(), book.clone()).prop_map(|(v, book)| Event::Viewed { v, book }),
            5 => (v.clone(), book.clone(), qty.clone()).prop_map(|(v, book, qty)| Event::CartAdd { v, book, qty }),
            3 => (v.clone(), book.clone(), qty).prop_map(|(v, book, qty)| Event::CartSetQty { v, book, qty }),
            3 => (v.clone(), book).prop_map(|(v, book)| Event::CartRemove { v, book }),
            2 => v.clone().prop_map(|v| Event::Undo { v }),
            2 => v.prop_map(|v| Event::Redo { v }),
        ]
    }

    /// Reference cart: fold plain commands over an empty `Vec`, no history involved.
    fn fold_cart(cmds: &[Event]) -> Vec<(u32, u32)> {
        let mut cart: Vec<(u32, u32)> = Vec::new();
        for e in cmds {
            match *e {
                Event::CartAdd { book, qty, .. } => match cart.iter_mut().find(|l| l.0 == book) {
                    Some(l) => l.1 = (l.1 + qty).min(MAX_QTY),
                    None => cart.push((book, qty)),
                },
                Event::CartSetQty { book, qty, .. } => {
                    if let Some(l) = cart.iter_mut().find(|l| l.0 == book) {
                        l.1 = qty;
                    }
                }
                Event::CartRemove { book, .. } => cart.retain(|l| l.0 != book),
                _ => unreachable!("only cart commands are folded"),
            }
        }
        cart
    }

    /// Would the reference accept this cart event? Valid, and not a no-op.
    fn effective(cmds: &[Event], e: &Event, catalog_len: u32) -> (bool, bool) {
        let cart = fold_cart(cmds);
        let (book, qty) = match *e {
            Event::CartAdd { book, qty, .. } | Event::CartSetQty { book, qty, .. } => {
                (book, Some(qty))
            }
            Event::CartRemove { book, .. } => (book, None),
            _ => unreachable!(),
        };
        let has = cart.iter().any(|l| l.0 == book);
        let valid = e.version() == 1
            && book < catalog_len
            && qty.is_none_or(|q| (1..=MAX_QTY).contains(&q))
            && match e {
                Event::CartAdd { .. } => has || cart.len() < MAX_LINES,
                _ => has,
            };
        if !valid {
            return (false, false);
        }
        let mut next = cmds.to_vec();
        next.push(e.clone());
        (true, fold_cart(&next) != cart)
    }

    proptest! {
        #[test]
        fn desk_replay_equals_applying_one_by_one(
            events in prop::collection::vec(desk_event_strategy(), 0..120)
        ) {
            let c = catalog();
            let mut one_by_one = Session::new();
            for e in &events {
                let before = one_by_one.snapshot(&c);
                if one_by_one.apply(&c, e.clone()).is_err() {
                    prop_assert_eq!(one_by_one.snapshot(&c), before, "an error changed the state");
                }
            }
            let mut replayed = Session::new();
            replayed.replay(&c, events);
            prop_assert_eq!(replayed.snapshot(&c), one_by_one.snapshot(&c));
            prop_assert_eq!(replayed.baskets(), one_by_one.baskets());
        }

        #[test]
        fn desk_compaction_replays_to_the_same_orders(
            events in prop::collection::vec(desk_event_strategy(), 0..120)
        ) {
            let c = catalog();
            let mut s = Session::new();
            s.replay(&c, events);
            let want = s.snapshot(&c);
            let mut t = Session::new();
            let report = t.replay(&c, compacted(&want));
            prop_assert_eq!(report.skipped, 0);
            let got = t.snapshot(&c);
            prop_assert_eq!(&got.waiting, &want.waiting);
            prop_assert_eq!(&got.served, &want.served);
            prop_assert_eq!(got.next_order, want.next_order);
            prop_assert_eq!(&got.cart, &want.cart);
            prop_assert_eq!(&got.recent, &want.recent);
        }

        #[test]
        fn cart_matches_a_replay_of_the_effective_commands(
            events in prop::collection::vec(event_strategy(), 0..120)
        ) {
            let c = catalog();
            let n = c.len() as u32;
            let mut s = Session::new();
            // Effective cart commands in order, and how many of them are currently done.
            let mut cmds: Vec<Event> = Vec::new();
            let mut cursor = 0usize;
            for e in events {
                let before = s.snapshot(&c);
                let result = s.apply(&c, e.clone());
                match &e {
                    Event::CartAdd { .. } | Event::CartSetQty { .. } | Event::CartRemove { .. } => {
                        let (valid, changes) = effective(&cmds[..cursor], &e, n);
                        prop_assert_eq!(result.is_ok(), valid, "{:?}", e);
                        if changes {
                            cmds.truncate(cursor);
                            cmds.push(e.clone());
                            cursor += 1;
                        }
                    }
                    Event::Undo { v: 1 } => {
                        prop_assert!(result.is_ok());
                        cursor = cursor.saturating_sub(1);
                    }
                    Event::Redo { v: 1 } => {
                        prop_assert!(result.is_ok());
                        if cursor < cmds.len() { cursor += 1; }
                    }
                    Event::Viewed { v, book } => {
                        prop_assert_eq!(result.is_ok(), *v == 1 && *book < n);
                    }
                    // Undo or Redo with a wrong version.
                    _ => prop_assert!(result.is_err()),
                }
                if result.is_err() {
                    prop_assert_eq!(&s.snapshot(&c), &before, "an error changed the state");
                }
                let now = s.snapshot(&c);
                prop_assert_eq!(lines(&now), fold_cart(&cmds[..cursor]));
                prop_assert_eq!(now.can_undo, cursor > 0);
                prop_assert_eq!(now.can_redo, cursor < cmds.len());
                prop_assert!(now.cart.len() <= MAX_LINES);
                prop_assert!(now.cart.iter().all(|l| (1..=MAX_QTY).contains(&l.qty)));
                let expected: u32 = now.cart.iter().map(|l| c.get(l.book).unwrap().price_cents * l.qty).sum();
                prop_assert_eq!(now.subtotal_cents, expected);
            }
        }

        #[test]
        fn undo_all_then_redo_all_restores_the_state(
            events in prop::collection::vec(event_strategy(), 0..120)
        ) {
            let c = catalog();
            let mut s = Session::new();
            for e in events {
                let _ = s.apply(&c, e);
            }
            let before = s.snapshot(&c);
            let mut steps = 0;
            while s.snapshot(&c).can_undo {
                s.apply(&c, UNDO).unwrap();
                steps += 1;
            }
            prop_assert!(s.snapshot(&c).cart.is_empty());
            for _ in 0..steps {
                s.apply(&c, REDO).unwrap();
            }
            prop_assert_eq!(s.snapshot(&c), before);
        }

        #[test]
        fn recent_order_matches_a_deque_model(
            events in prop::collection::vec(event_strategy(), 0..150)
        ) {
            let c = catalog();
            let mut s = Session::new();
            let mut model: VecDeque<u32> = VecDeque::new();
            for e in events {
                if let Event::Viewed { v: 1, book } = e
                    && (book as usize) < c.len()
                {
                    model.retain(|&b| b != book);
                    model.push_front(book);
                    model.truncate(RECENT_CAPACITY);
                }
                let _ = s.apply(&c, e);
                prop_assert_eq!(s.snapshot(&c).recent, model.iter().copied().collect::<Vec<_>>());
            }
        }

        #[test]
        fn replay_equals_applying_one_by_one(
            events in prop::collection::vec(event_strategy(), 0..150)
        ) {
            let c = catalog();
            let mut one_by_one = Session::new();
            let mut errors = 0u32;
            for e in &events {
                if one_by_one.apply(&c, e.clone()).is_err() {
                    errors += 1;
                }
            }
            let mut replayed = Session::new();
            let report = replayed.replay(&c, events.clone());
            prop_assert_eq!(report.skipped, errors);
            prop_assert_eq!(report.applied + report.skipped, events.len() as u32);
            prop_assert_eq!(replayed.snapshot(&c), one_by_one.snapshot(&c));
            prop_assert_eq!(report.view.cart, one_by_one.snapshot(&c).cart);
        }
    }
}
