//! The bought-together graph: products that share an order are joined by an edge, and
//! the edge weight counts how many orders they shared.
//!
//! Adjacency lists hold `(neighbour, weight)` pairs. Finding an edge scans one
//! list, so the cost of an update grows with the degree of the node.

use crate::order::sort_by;

/// An undirected weighted graph over nodes `0..n`. No self edges.
#[derive(Debug, Clone)]
pub struct CoGraph {
    adj: Vec<Vec<(u32, u32)>>,
}

impl CoGraph {
    /// A graph with `n` nodes and no edges.
    pub fn new(n: usize) -> Self {
        Self {
            adj: vec![Vec::new(); n],
        }
    }

    /// Add one basket. Ids at or above `n` are ignored and repeated ids count
    /// once. Every pair of the remaining ids gains weight +1.
    pub fn add_basket(&mut self, basket: &[u32]) {
        let n = self.adj.len() as u32;
        let mut ids: Vec<u32> = basket.iter().copied().filter(|&id| id < n).collect();
        sort_by(&mut ids, &|a, b| a.cmp(b));
        ids.dedup();
        for (i, &a) in ids.iter().enumerate() {
            for &b in &ids[i + 1..] {
                Self::bump(&mut self.adj[a as usize], b);
                Self::bump(&mut self.adj[b as usize], a);
            }
        }
    }

    /// Add 1 to the entry for `other` in `list`, or start it at 1.
    fn bump(list: &mut Vec<(u32, u32)>, other: u32) {
        match list.iter_mut().find(|e| e.0 == other) {
            Some(entry) => entry.1 += 1,
            None => list.push((other, 1)),
        }
    }

    /// The `k` heaviest neighbours of `node` as `(neighbour, weight)`: heavier
    /// first, equal weights by lower id. Edges lighter than `least` are left out:
    /// one shared basket is chance, not a habit.
    pub fn neighbours(&self, node: u32, least: u32, k: usize) -> Vec<(u32, u32)> {
        let Some(list) = self.adj.get(node as usize) else {
            return Vec::new();
        };
        let mut sorted: Vec<(u32, u32)> = list.iter().copied().filter(|e| e.1 >= least).collect();
        sort_by(&mut sorted, &|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        sorted.truncate(k);
        sorted
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    use std::collections::{BTreeSet, HashMap};

    #[test]
    fn counts_pairs_and_ignores_bad_ids() {
        let mut g = CoGraph::new(4);
        g.add_basket(&[0, 1, 1, 9]);
        g.add_basket(&[1, 0, 2]);
        assert_eq!(g.neighbours(1, 1, 5), vec![(0, 2), (2, 1)]);
        assert_eq!(g.neighbours(1, 2, 5), vec![(0, 2)]);
        assert_eq!(g.neighbours(0, 1, 1), vec![(1, 2)]);
        assert!(g.neighbours(3, 1, 5).is_empty() && g.neighbours(99, 1, 5).is_empty());
    }

    proptest! {
        #[test]
        fn matches_pair_counting(
            n in 1usize..8,
            baskets in prop::collection::vec(prop::collection::vec(0u32..10, 0..6), 0..40),
            least in 0u32..4,
            k in 0usize..9,
        ) {
            let mut g = CoGraph::new(n);
            let mut pairs: HashMap<(u32, u32), u32> = HashMap::new();
            for basket in &baskets {
                g.add_basket(basket);
                let ids: BTreeSet<u32> = basket.iter().copied().filter(|&i| (i as usize) < n).collect();
                for &a in &ids {
                    for &b in ids.iter().filter(|&&b| b != a) {
                        *pairs.entry((a, b)).or_default() += 1;
                    }
                }
            }
            for a in 0..n as u32 {
                let mut want: Vec<(u32, u32)> = pairs.iter()
                    .filter(|(p, w)| p.0 == a && **w >= least)
                    .map(|(p, w)| (p.1, *w))
                    .collect();
                want.sort_by(|p, q| q.1.cmp(&p.1).then(p.0.cmp(&q.0)));
                want.truncate(k);
                prop_assert_eq!(g.neighbours(a, least, k), want);
            }
        }
    }
}
