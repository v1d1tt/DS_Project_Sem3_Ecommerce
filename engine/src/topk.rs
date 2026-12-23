//! Top-k selection with a bounded min-heap.
//!
//! The heap holds the best `k` items seen so far. Its root is the worst of
//! them, so a new item only needs one comparison with the root. A result page
//! never sorts more than it shows.

use crate::heap::MinHeap;
use std::cmp::Reverse;

/// Return the `k` best `(score, id)` pairs: higher score first, and for equal
/// scores the lower id first.
pub fn top_k<S: Ord + Copy>(items: impl IntoIterator<Item = (S, u32)>, k: usize) -> Vec<(S, u32)> {
    // A bigger key is a better item: high score, then low id.
    let mut heap: MinHeap<(S, Reverse<u32>)> = MinHeap::new();
    for (score, id) in items {
        let key = (score, Reverse(id));
        if heap.len() < k {
            heap.push(key);
        } else if heap.peek().is_some_and(|worst| key > *worst) {
            heap.pop();
            heap.push(key);
        }
    }
    let mut best: Vec<(S, u32)> = heap
        .into_sorted_vec()
        .into_iter()
        .map(|(score, Reverse(id))| (score, id))
        .collect();
    best.reverse();
    best
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    #[test]
    fn picks_best_with_ties_to_lower_id() {
        let items = [(5, 4), (9, 7), (5, 2), (1, 0), (9, 3)];
        assert_eq!(top_k(items, 3), vec![(9, 3), (9, 7), (5, 2)]);
    }

    #[test]
    fn k_zero_and_k_larger_than_input() {
        assert!(top_k([(1, 1)], 0).is_empty());
        assert_eq!(top_k([(1, 1), (2, 2)], 9), vec![(2, 2), (1, 1)]);
        assert!(top_k(std::iter::empty::<(u8, u32)>(), 3).is_empty());
    }

    proptest! {
        #[test]
        fn matches_full_sort(
            items in prop::collection::vec((0u32..20, 0u32..1000), 0..200),
            k in 0usize..30,
        ) {
            // Make ids unique so the reference order is fully defined.
            let items: Vec<(u32, u32)> = items.into_iter().enumerate()
                .map(|(i, (s, id))| (s, id * 1000 + i as u32)).collect();
            let mut expected = items.clone();
            expected.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
            expected.truncate(k);
            prop_assert_eq!(top_k(items, k), expected);
        }
    }
}
