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

use serde::{Deserialize, Serialize};

use crate::catalog::Catalog;
use crate::history::History;
use crate::lru::Lru;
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
}

impl Event {
    fn version(&self) -> u8 {
        match self {
            Event::Viewed { v, .. }
            | Event::CartAdd { v, .. }
            | Event::CartSetQty { v, .. }
            | Event::CartRemove { v, .. }
            | Event::Undo { v }
            | Event::Redo { v } => *v,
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
        }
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
        Event::Undo { .. } | Event::Redo { .. } => String::new(),
    }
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
            SessionDiagram::Stacks { .. } => panic!("expected the lru diagram"),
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
