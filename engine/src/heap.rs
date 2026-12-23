//! A binary min-heap stored in a `Vec`.
//!
//! The children of slot `i` sit at `2i + 1` and `2i + 2`. The packing queue of the
//! desk leaves the shop through this heap, and top-k selection keeps its best
//! items in it.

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

    /// Add an item and sift it up.
    pub fn push(&mut self, item: T) {
        self.items.push(item);
        let mut i = self.items.len() - 1;
        while i > 0 {
            let parent = (i - 1) / 2;
            if self.items[i] >= self.items[parent] {
                break;
            }
            self.items.swap(i, parent);
            i = parent;
        }
    }

    /// Remove and return the smallest item; the last item takes the root and
    /// sifts down.
    pub fn pop(&mut self) -> Option<T> {
        if self.items.is_empty() {
            return None;
        }
        let root = self.items.swap_remove(0);
        if self.items.is_empty() {
            return Some(root);
        }
        let len = self.items.len();
        let mut i = 0;
        loop {
            let left = 2 * i + 1;
            if left >= len {
                break;
            }
            let mut child = left;
            if left + 1 < len {
                if self.items[left + 1] < self.items[left] {
                    child = left + 1;
                }
            }
            if self.items[child] >= self.items[i] {
                break;
            }
            self.items.swap(i, child);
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

    /// Consume the heap and return its items from smallest to largest.
    pub fn into_sorted_vec(mut self) -> Vec<T> {
        let mut out = Vec::with_capacity(self.items.len());
        while let Some(item) = self.pop() {
            out.push(item);
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    use std::cmp::Reverse;
    use std::collections::BinaryHeap;

    fn assert_heap_property<T: Ord + Clone>(h: &MinHeap<T>) {
        let s = &h.items;
        for i in 1..s.len() {
            assert!(s[(i - 1) / 2] <= s[i], "heap property broken at slot {i}");
        }
    }

    #[test]
    fn push_pop_gives_sorted_order() {
        let mut h = MinHeap::new();
        for x in [5, 3, 8, 1, 9, 2, 2] {
            h.push(x);
        }
        assert_eq!(h.peek(), Some(&1));
        assert_eq!(h.into_sorted_vec(), vec![1, 2, 2, 3, 5, 8, 9]);
    }

    #[test]
    fn pop_on_empty_is_none() {
        let mut h: MinHeap<u8> = MinHeap::new();
        assert_eq!(h.pop(), None);
        assert!(h.is_empty());
    }

    #[test]
    fn equal_priority_leaves_in_fifo_order_with_sequence_keys() {
        let mut h = MinHeap::new();
        // Key is (priority, sequence); the label rides along as the third part.
        let jobs = [(2, "a"), (1, "b"), (2, "c"), (1, "d"), (2, "e"), (1, "f")];
        for (seq, (prio, name)) in jobs.iter().enumerate() {
            h.push((*prio, seq as u32, *name));
        }
        let order: Vec<&str> = h.into_sorted_vec().into_iter().map(|k| k.2).collect();
        assert_eq!(order, ["b", "d", "f", "a", "c", "e"]);
    }

    proptest! {
        #[test]
        fn matches_std_binary_heap(ops in prop::collection::vec(prop::option::of(0i16..40), 0..300)) {
            let mut mine = MinHeap::new();
            let mut reference = BinaryHeap::new();
            for op in ops {
                match op {
                    Some(x) => {
                        mine.push(x);
                        reference.push(Reverse(x));
                    }
                    None => {
                        prop_assert_eq!(mine.pop(), reference.pop().map(|r| r.0));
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
