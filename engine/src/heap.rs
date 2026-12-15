//! A binary min-heap stored in a `Vec`.
//!
//! The children of slot `i` sit at `2i + 1` and `2i + 2`. Every step is
//! reported with the slot it touched, so the X-ray can draw the sift.

use crate::trace::{Count, Tracer};

/// A min-heap: the smallest item is always at slot 0.
#[derive(Debug, Clone, Default)]
pub struct MinHeap<T: Ord + Clone> {
    items: Vec<T>,
}

impl<T: Ord + Clone> MinHeap<T> {
    /// An empty heap.
    pub fn new() -> Self {
        Self { items: Vec::new() }
    }

    /// Add an item and sift it up. Steps: "place", then "compare" and "swap".
    pub fn push(&mut self, item: T, tracer: &mut impl Tracer) {
        self.items.push(item);
        let mut i = self.items.len() - 1;
        tracer.step(i as u32, "place", || slot_label(i));
        while i > 0 {
            let parent = (i - 1) / 2;
            tracer.step(parent as u32, "compare", || slot_label(parent));
            if self.items[i] >= self.items[parent] {
                break;
            }
            self.items.swap(i, parent);
            tracer.step(parent as u32, "swap", || slot_label(parent));
            i = parent;
        }
    }

    /// Remove and return the smallest item. Steps: "take-root", "move-last",
    /// then "compare" and "swap" while the moved item sifts down.
    pub fn pop(&mut self, tracer: &mut impl Tracer) -> Option<T> {
        if self.items.is_empty() {
            return None;
        }
        tracer.step(0, "take-root", || slot_label(0));
        let root = self.items.swap_remove(0);
        if self.items.is_empty() {
            return Some(root);
        }
        tracer.step(0, "move-last", || slot_label(0));
        let len = self.items.len();
        let mut i = 0;
        loop {
            let left = 2 * i + 1;
            if left >= len {
                break;
            }
            let mut child = left;
            if left + 1 < len {
                tracer.step((left + 1) as u32, "compare", || slot_label(left + 1));
                if self.items[left + 1] < self.items[left] {
                    child = left + 1;
                }
            }
            tracer.step(child as u32, "compare", || slot_label(child));
            if self.items[child] >= self.items[i] {
                break;
            }
            self.items.swap(i, child);
            tracer.step(child as u32, "swap", || slot_label(child));
            i = child;
        }
        Some(root)
    }

    /// The smallest item, without removing it.
    pub fn peek(&self) -> Option<&T> {
        self.items.first()
    }

    /// Number of items.
    pub fn len(&self) -> usize {
        self.items.len()
    }

    /// True when the heap has no items.
    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    /// The items in heap order (array order, not sorted), for the X-ray.
    pub fn as_slice(&self) -> &[T] {
        &self.items
    }

    /// Consume the heap and return its items from smallest to largest.
    pub fn into_sorted_vec(mut self) -> Vec<T> {
        let mut count = Count::default();
        let mut out = Vec::with_capacity(self.items.len());
        while let Some(item) = self.pop(&mut count) {
            out.push(item);
        }
        out
    }
}

/// The heap holds any `Ord` item, so labels name the slot, not the value.
fn slot_label(i: usize) -> String {
    format!("slot {i}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::trace::Trace;
    use proptest::prelude::*;
    use std::cmp::Reverse;
    use std::collections::BinaryHeap;

    fn assert_heap_property<T: Ord + Clone>(h: &MinHeap<T>) {
        let s = h.as_slice();
        for i in 1..s.len() {
            assert!(s[(i - 1) / 2] <= s[i], "heap property broken at slot {i}");
        }
    }

    #[test]
    fn push_pop_gives_sorted_order() {
        let mut h = MinHeap::new();
        let mut c = Count::default();
        for x in [5, 3, 8, 1, 9, 2, 2] {
            h.push(x, &mut c);
        }
        assert_eq!(h.peek(), Some(&1));
        assert_eq!(h.into_sorted_vec(), vec![1, 2, 2, 3, 5, 8, 9]);
    }

    #[test]
    fn pop_on_empty_is_none_and_silent() {
        let mut h: MinHeap<u8> = MinHeap::new();
        let mut t = Trace::new("heap", "pop");
        assert_eq!(h.pop(&mut t), None);
        assert!(t.is_empty() && h.is_empty());
    }

    #[test]
    fn trace_of_known_operations() {
        let mut h = MinHeap::new();
        let mut t = Trace::new("heap", "push");
        h.push(3, &mut t);
        h.push(1, &mut t);
        assert_eq!(t.actions(), ["place", "place", "compare", "swap"]);
        assert_eq!(h.as_slice(), &[1, 3]);
        let mut t = Trace::new("heap", "pop");
        assert_eq!(h.pop(&mut t), Some(1));
        assert_eq!(t.actions(), ["take-root", "move-last"]);
        assert_eq!(t.steps[1].node, 0);
    }

    #[test]
    fn sift_down_trace_uses_slot_indices() {
        let mut h = MinHeap::new();
        let mut c = Count::default();
        for x in [1, 2, 3, 4] {
            h.push(x, &mut c);
        }
        let mut t = Trace::new("heap", "pop");
        h.pop(&mut t);
        // Slots after take-root and move-last: [4, 2, 3]. Compare 3 vs 2, then
        // 2 vs 4, swap into slot 1.
        assert_eq!(
            t.actions(),
            ["take-root", "move-last", "compare", "compare", "swap"]
        );
        let nodes: Vec<u32> = t.steps.iter().map(|s| s.node).collect();
        assert_eq!(nodes, [0, 0, 2, 1, 1]);
    }

    #[test]
    fn equal_priority_leaves_in_fifo_order_with_sequence_keys() {
        let mut h = MinHeap::new();
        let mut c = Count::default();
        // Key is (priority, sequence); the label rides along as the third part.
        let jobs = [(2, "a"), (1, "b"), (2, "c"), (1, "d"), (2, "e"), (1, "f")];
        for (seq, (prio, name)) in jobs.iter().enumerate() {
            h.push((*prio, seq as u32, *name), &mut c);
        }
        let order: Vec<&str> = h.into_sorted_vec().into_iter().map(|k| k.2).collect();
        assert_eq!(order, ["b", "d", "f", "a", "c", "e"]);
    }

    proptest! {
        #[test]
        fn matches_std_binary_heap(ops in prop::collection::vec(prop::option::of(0i16..40), 0..300)) {
            let mut mine = MinHeap::new();
            let mut reference = BinaryHeap::new();
            let mut t = Trace::new("heap", "op");
            for op in ops {
                match op {
                    Some(x) => {
                        mine.push(x, &mut t);
                        reference.push(Reverse(x));
                    }
                    None => {
                        prop_assert_eq!(mine.pop(&mut t), reference.pop().map(|r| r.0));
                    }
                }
                prop_assert_eq!(mine.len(), reference.len());
                prop_assert_eq!(mine.peek(), reference.peek().map(|r| &r.0));
                assert_heap_property(&mine);
            }
            let expected: Vec<i16> = reference.into_sorted_vec().into_iter().rev().map(|r| r.0).collect();
            prop_assert_eq!(mine.into_sorted_vec(), expected);
        }
    }
}
