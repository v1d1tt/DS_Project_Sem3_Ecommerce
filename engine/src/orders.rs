//! The order desk: waiting orders in a binary min-heap, served orders on a stack.
//!
//! The heap key is `(0 for express or 1 for standard, sequence number)`, so an
//! express order always leaves first and orders of the same kind leave oldest
//! first. Serving an order pushes it on the served stack; putting it back pops
//! the stack and pushes the order into the heap with its original key.
//!
//! A sorted list is kept beside the heap only to count what the naive way
//! would cost (insert in order, take from the front).

use serde::Serialize;

use crate::heap::MinHeap;
use crate::history::Stack;
use crate::trace::{Count, Tracer};

/// Most orders waiting in the queue at once.
pub const MAX_WAITING: usize = 500;
/// Most simulated shoppers in one `simulate` event.
pub const MAX_SIMULATE: u32 = 20;
/// Most orders kept on the served stack. Past it the oldest served order
/// leaves the stack for good and can no longer be put back.
pub const MAX_SERVED: usize = 100;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    Visitor,
    Simulated,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct OrderLine {
    pub book: u32,
    pub qty: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Order {
    /// Global, increasing, starts at 1.
    pub seq: u32,
    pub lines: Vec<OrderLine>,
    pub total_cents: u32,
    pub express: bool,
    pub source: Source,
    /// The number in "Simulated shopper N"; 0 for the visitor.
    pub shopper: u32,
}

impl Order {
    /// Who placed it, as the desk shows it.
    pub fn label(&self) -> String {
        match self.source {
            Source::Visitor => "You".to_string(),
            Source::Simulated => format!("Simulated shopper {}", self.shopper),
        }
    }
}

/// An order before it has a number.
#[derive(Debug, Clone)]
pub struct Draft {
    pub lines: Vec<OrderLine>,
    pub total_cents: u32,
    pub express: bool,
    pub source: Source,
}

type Key = (u8, u32);

fn key(order: &Order) -> Key {
    (if order.express { 0 } else { 1 }, order.seq)
}

/// A sorted `Vec` that counts the work of keeping it sorted: the naive queue.
#[derive(Debug, Clone, Default)]
struct SortedList {
    items: Vec<Key>,
}

impl SortedList {
    /// Scan from the front for the place, then shift everything after it.
    fn insert(&mut self, k: Key, count: &mut Count) {
        let mut pos = self.items.len();
        for (i, item) in self.items.iter().enumerate() {
            count.step(i as u32, "compare", String::new);
            if *item > k {
                pos = i;
                break;
            }
        }
        for i in pos..self.items.len() {
            count.step(i as u32, "shift", String::new);
        }
        self.items.insert(pos, k);
    }

    /// Take the front and shift the rest down one place.
    fn pop_front(&mut self, count: &mut Count) -> Option<Key> {
        if self.items.is_empty() {
            return None;
        }
        count.step(0, "take", String::new);
        for i in 1..self.items.len() {
            count.step(i as u32, "shift", String::new);
        }
        Some(self.items.remove(0))
    }
}

/// Every order ever placed (never deleted), the waiting heap and the served stack.
#[derive(Debug, Clone, Default)]
pub struct OrderQueue {
    /// `orders[seq - 1]` is the order with that number.
    orders: Vec<Order>,
    heap: MinHeap<Key>,
    served: Stack<u32>,
    naive: SortedList,
    naive_count: Count,
    simulated: u32,
}

impl OrderQueue {
    pub fn new() -> Self {
        Self::default()
    }

    /// Number of orders waiting.
    pub fn waiting_len(&self) -> usize {
        self.heap.len()
    }

    /// The number the next order will get.
    pub fn next_seq(&self) -> u32 {
        self.orders.len() as u32 + 1
    }

    /// Room for `count` more waiting orders?
    pub fn check_room(&self, count: usize) -> Result<(), String> {
        if self.heap.len() + count > MAX_WAITING {
            Err(format!(
                "the desk holds at most {MAX_WAITING} waiting orders; serve some first"
            ))
        } else {
            Ok(())
        }
    }

    /// Add an order to the heap. Steps are the heap's: "place", "compare", "swap".
    pub fn place(&mut self, draft: Draft, tracer: &mut impl Tracer) -> Result<u32, String> {
        self.check_room(1)?;
        let shopper = if draft.source == Source::Simulated {
            self.simulated += 1;
            self.simulated
        } else {
            0
        };
        let order = Order {
            seq: self.next_seq(),
            lines: draft.lines,
            total_cents: draft.total_cents,
            express: draft.express,
            source: draft.source,
            shopper,
        };
        let seq = order.seq;
        let k = key(&order);
        self.orders.push(order);
        self.heap.push(k, tracer);
        self.naive.insert(k, &mut self.naive_count);
        Ok(seq)
    }

    /// Take the next order off the heap and put it on the served stack.
    /// Steps: the heap's, then "stack-push", then "stack-forget" if the stack
    /// went past [`MAX_SERVED`].
    pub fn serve(&mut self, tracer: &mut impl Tracer) -> Option<u32> {
        let (_, seq) = self.heap.pop(tracer)?;
        self.naive.pop_front(&mut self.naive_count);
        let slot = self.served.len();
        self.served.push(seq);
        tracer.step(slot as u32, "stack-push", || format!("served #{slot}"));
        if self.served.len() > MAX_SERVED {
            self.served.drop_bottom();
            tracer.step(0, "stack-forget", || format!("keeps {MAX_SERVED}"));
        }
        Some(seq)
    }

    /// Number of orders on the served stack.
    pub fn served_len(&self) -> usize {
        self.served.len()
    }

    /// Pop the last served order and push it back into the heap with its original key.
    /// Steps: "stack-pop", then the heap's.
    /// `Ok(None)` when nothing was served; an error when the heap is full.
    pub fn put_back(&mut self, tracer: &mut impl Tracer) -> Result<Option<u32>, String> {
        if self.served.is_empty() {
            return Ok(None);
        }
        self.check_room(1)?;
        let Some(seq) = self.served.pop() else {
            return Ok(None);
        };
        let slot = self.served.len();
        tracer.step(slot as u32, "stack-pop", || format!("served #{slot}"));
        let k = key(&self.orders[seq as usize - 1]);
        self.heap.push(k, tracer);
        self.naive.insert(k, &mut self.naive_count);
        Ok(Some(seq))
    }

    pub fn order(&self, seq: u32) -> Option<&Order> {
        self.orders.get(seq.checked_sub(1)? as usize)
    }

    /// Every order ever placed, oldest first.
    pub fn all(&self) -> &[Order] {
        &self.orders
    }

    /// Waiting order numbers in the order they will be served.
    pub fn waiting(&self) -> Vec<u32> {
        self.heap
            .clone()
            .into_sorted_vec()
            .into_iter()
            .map(|(_, seq)| seq)
            .collect()
    }

    /// Waiting order numbers in heap (array) order, for the diagram.
    pub fn heap_slots(&self) -> Vec<u32> {
        self.heap.as_slice().iter().map(|&(_, seq)| seq).collect()
    }

    /// Served order numbers, newest first.
    pub fn served(&self) -> Vec<u32> {
        self.served.iter().copied().collect()
    }

    /// Steps the naive sorted list has needed so far (a running total).
    pub fn naive_total(&self) -> u64 {
        self.naive_count.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::trace::Trace;
    use proptest::prelude::*;
    use std::cmp::Reverse;
    use std::collections::BinaryHeap;

    fn draft(express: bool) -> Draft {
        Draft {
            lines: vec![OrderLine { book: 0, qty: 1 }],
            total_cents: 100,
            express,
            source: Source::Visitor,
        }
    }

    fn place(q: &mut OrderQueue, express: bool) -> u32 {
        q.place(draft(express), &mut Count::default()).unwrap()
    }

    #[test]
    fn express_first_then_oldest_first() {
        let mut q = OrderQueue::new();
        let a = place(&mut q, false);
        let b = place(&mut q, false);
        let c = place(&mut q, true);
        let d = place(&mut q, false);
        let e = place(&mut q, true);
        assert_eq!(q.waiting(), [c, e, a, b, d]);
        let mut served = Vec::new();
        while let Some(s) = q.serve(&mut Count::default()) {
            served.push(s);
        }
        assert_eq!(served, [c, e, a, b, d]);
        assert_eq!(q.served(), [d, b, a, e, c]);
    }

    #[test]
    fn put_back_keeps_the_original_key() {
        let mut q = OrderQueue::new();
        let c = &mut Count::default();
        let a = place(&mut q, false);
        let b = place(&mut q, false);
        assert_eq!(q.serve(c), Some(a));
        let e = place(&mut q, true);
        assert_eq!(q.serve(c), Some(e));
        assert_eq!(q.serve(c), Some(b));
        // Served stack, newest first: b, e, a.
        assert_eq!(q.put_back(c), Ok(Some(b)));
        assert_eq!(q.put_back(c), Ok(Some(e)));
        assert_eq!(q.waiting(), [e, b]);
        assert_eq!(q.put_back(c), Ok(Some(a)));
        assert_eq!(q.waiting(), [e, a, b]);
        assert_eq!(q.put_back(c), Ok(None));
    }

    #[test]
    fn empty_queue_serves_nothing_and_traces_nothing() {
        let mut q = OrderQueue::new();
        let mut t = Trace::new("heap", "serve");
        assert_eq!(q.serve(&mut t), None);
        assert_eq!(q.put_back(&mut t), Ok(None));
        assert!(t.is_empty());
    }

    #[test]
    fn serve_and_put_back_trace_both_structures() {
        let mut q = OrderQueue::new();
        place(&mut q, false);
        let mut t = Trace::new("heap", "serve");
        q.serve(&mut t);
        assert_eq!(t.actions(), ["take-root", "stack-push"]);
        let mut t = Trace::new("heap", "put back");
        q.put_back(&mut t).unwrap();
        assert_eq!(t.actions(), ["stack-pop", "place"]);
    }

    #[test]
    fn the_queue_is_capped() {
        let mut q = OrderQueue::new();
        for _ in 0..MAX_WAITING {
            place(&mut q, false);
        }
        assert!(q.place(draft(true), &mut Count::default()).is_err());
        assert!(q.check_room(1).is_err());
        assert_eq!(q.waiting_len(), MAX_WAITING);
        // Serving makes room; putting it back into a full queue is refused.
        let first = q.serve(&mut Count::default()).unwrap();
        place(&mut q, false);
        assert!(q.put_back(&mut Count::default()).is_err());
        assert_eq!(q.served(), [first]);
        assert_eq!(q.waiting_len(), MAX_WAITING);
    }

    #[test]
    fn the_served_stack_keeps_the_newest_100() {
        let mut q = OrderQueue::new();
        for _ in 0..150 {
            place(&mut q, false);
        }
        for _ in 0..150 {
            q.serve(&mut Count::default());
        }
        let served = q.served();
        assert_eq!(served.len(), MAX_SERVED);
        assert_eq!((served[0], served[MAX_SERVED - 1]), (150, 51));
        for _ in 0..MAX_SERVED {
            assert!(q.put_back(&mut Count::default()).unwrap().is_some());
        }
        assert_eq!(q.put_back(&mut Count::default()), Ok(None));
        assert_eq!(q.waiting_len(), MAX_SERVED);
    }

    #[test]
    fn the_naive_list_costs_more_than_the_heap() {
        let mut q = OrderQueue::new();
        let mut heap_steps = Count::default();
        for i in 0..200u32 {
            // Newest express first is the worst case for a list kept in order.
            q.place(draft(i % 3 == 0), &mut heap_steps).unwrap();
        }
        assert!(
            q.naive_total() > heap_steps.0,
            "{} vs {}",
            q.naive_total(),
            heap_steps.0
        );
    }

    /// One step of the property test.
    #[derive(Debug, Clone)]
    enum Op {
        Place(bool),
        Serve,
        PutBack,
    }

    proptest! {
        #[test]
        fn matches_std_binary_heap_with_a_served_stack(
            ops in prop::collection::vec(
                prop_oneof![
                    4 => any::<bool>().prop_map(Op::Place),
                    3 => Just(Op::Serve),
                    2 => Just(Op::PutBack),
                ],
                0..300,
            )
        ) {
            let mut q = OrderQueue::new();
            let mut reference: BinaryHeap<Reverse<(u8, u32)>> = BinaryHeap::new();
            let mut stack: Vec<(u8, u32)> = Vec::new();
            let mut next = 1u32;
            for op in ops {
                match op {
                    Op::Place(express) => {
                        let k = (if express { 0 } else { 1 }, next);
                        let got = q.place(draft(express), &mut Count::default());
                        if reference.len() >= MAX_WAITING {
                            prop_assert!(got.is_err());
                        } else {
                            prop_assert_eq!(got, Ok(next));
                            reference.push(Reverse(k));
                            next += 1;
                        }
                    }
                    Op::Serve => {
                        let want = reference.pop().map(|r| r.0);
                        if let Some(k) = want {
                            stack.push(k);
                            if stack.len() > MAX_SERVED {
                                stack.remove(0);
                            }
                        }
                        prop_assert_eq!(q.serve(&mut Count::default()), want.map(|k| k.1));
                    }
                    Op::PutBack => {
                        // The queue has room in these runs; the cap is covered by its own test.
                        let want = stack.pop();
                        if let Some(k) = want {
                            reference.push(Reverse(k));
                        }
                        prop_assert_eq!(q.put_back(&mut Count::default()), Ok(want.map(|k| k.1)));
                    }
                }
                prop_assert_eq!(q.waiting_len(), reference.len());
                prop_assert_eq!(q.served(), stack.iter().rev().map(|k| k.1).collect::<Vec<_>>());
                let sorted: Vec<u32> = reference.clone().into_sorted_vec().into_iter().rev().map(|r| r.0.1).collect();
                prop_assert_eq!(q.waiting(), sorted);
                // The naive list holds the same keys in the same order.
                let naive: Vec<u32> = q.naive.items.iter().map(|k| k.1).collect();
                prop_assert_eq!(naive, q.waiting());
            }
        }
    }
}
