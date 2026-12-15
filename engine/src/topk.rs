//! Top-k selection with a bounded min-heap.
//!
//! The heap holds the best `k` items seen so far. Its root is the worst of
//! them, so a new item only needs one comparison with the root.

use crate::heap::MinHeap;
use crate::trace::{Count, Tracer};
use std::cmp::Reverse;

/// Return the `k` best `(score, id)` pairs: higher score first, and for equal
/// scores the lower id first.
///
/// Steps, one group per item: "offer", then "keep" (heap not full yet),
/// "replace" (beat the worst kept item) or "skip". The node is the item id.
/// The heap's own sift steps are not traced here.
pub fn top_k(
    items: impl IntoIterator<Item = (u32, u32)>,
    k: usize,
    tracer: &mut impl Tracer,
) -> Vec<(u32, u32)> {
    // A bigger key is a better item: high score, then low id.
    let mut heap: MinHeap<(u32, Reverse<u32>)> = MinHeap::new();
    let mut quiet = Count::default();
    for (score, id) in items {
        let label = || format!("id {id} score {score}");
        tracer.step(id, "offer", label);
        let key = (score, Reverse(id));
        if heap.len() < k {
            heap.push(key, &mut quiet);
            tracer.step(id, "keep", label);
        } else if heap.peek().is_some_and(|worst| key > *worst) {
            heap.pop(&mut quiet);
            heap.push(key, &mut quiet);
            tracer.step(id, "replace", label);
        } else {
            tracer.step(id, "skip", label);
        }
    }
    let mut best: Vec<(u32, u32)> = heap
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
    use crate::trace::Trace;
    use proptest::prelude::*;

    #[test]
    fn picks_best_with_ties_to_lower_id() {
        let mut c = Count::default();
        let items = [(5, 4), (9, 7), (5, 2), (1, 0), (9, 3)];
        assert_eq!(top_k(items, 3, &mut c), vec![(9, 3), (9, 7), (5, 2)]);
    }

    #[test]
    fn k_zero_and_k_larger_than_input() {
        let mut c = Count::default();
        assert!(top_k([(1, 1)], 0, &mut c).is_empty());
        assert_eq!(top_k([(1, 1), (2, 2)], 9, &mut c), vec![(2, 2), (1, 1)]);
        assert!(top_k(std::iter::empty(), 3, &mut c).is_empty());
    }

    #[test]
    fn trace_of_known_run() {
        let mut t = Trace::new("topk", "top_k");
        let out = top_k([(5, 1), (3, 2), (9, 3), (1, 4)], 2, &mut t);
        assert_eq!(out, vec![(9, 3), (5, 1)]);
        assert_eq!(
            t.actions(),
            [
                "offer", "keep", "offer", "keep", "offer", "replace", "offer", "skip"
            ]
        );
        assert_eq!(t.steps[5].node, 3);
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
            let mut c = Count::default();
            prop_assert_eq!(top_k(items.clone(), k, &mut c), expected);
            prop_assert_eq!(c.0 as usize, items.len() * 2);
        }
    }
}
