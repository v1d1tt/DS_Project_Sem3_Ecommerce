//! A co-purchase graph: books that share a basket are joined by an edge, and
//! the edge weight counts how many baskets they shared.
//!
//! Adjacency lists hold `(neighbour, weight)` pairs. Finding an edge scans one
//! list, so the cost of an update grows with the degree of the node.

use crate::trace::Tracer;

/// An undirected weighted graph over nodes `0..n`. No self edges.
#[derive(Debug, Clone)]
pub struct CoGraph {
    adj: Vec<Vec<(u32, u32)>>,
    edges: usize,
}

impl CoGraph {
    /// A graph with `n` nodes and no edges.
    pub fn new(n: usize) -> Self {
        Self {
            adj: vec![Vec::new(); n],
            edges: 0,
        }
    }

    /// Add one basket. Ids at or above `n` are ignored and repeated ids count
    /// once. Every pair of the remaining ids gains weight +1.
    ///
    /// Steps: "visit" per id; per pair, "scan" per list entry checked, then
    /// "edge-new" or "edge-inc" (node is the lower id of the pair).
    pub fn add_basket(&mut self, basket: &[u32], tracer: &mut impl Tracer) {
        let n = self.adj.len() as u32;
        let mut ids: Vec<u32> = basket.iter().copied().filter(|&id| id < n).collect();
        ids.sort_unstable();
        ids.dedup();
        for &id in &ids {
            tracer.step(id, "visit", || format!("book {id}"));
        }
        for (i, &a) in ids.iter().enumerate() {
            for &b in &ids[i + 1..] {
                let list = &mut self.adj[a as usize];
                let mut found = None;
                for (pos, &(other, _)) in list.iter().enumerate() {
                    tracer.step(a, "scan", || format!("{a}-{other}"));
                    if other == b {
                        found = Some(pos);
                        break;
                    }
                }
                match found {
                    Some(pos) => {
                        list[pos].1 += 1;
                        tracer.step(a, "edge-inc", || format!("{a}-{b} now {}", list[pos].1));
                        // The mirror entry in `b`'s list exists whenever `a`'s does.
                        Self::bump(&mut self.adj[b as usize], a);
                    }
                    None => {
                        list.push((b, 1));
                        tracer.step(a, "edge-new", || format!("{a}-{b}"));
                        self.adj[b as usize].push((a, 1));
                        self.edges += 1;
                    }
                }
            }
        }
    }

    /// Add 1 to the entry for `other` in `list` (it must exist).
    fn bump(list: &mut [(u32, u32)], other: u32) {
        if let Some(entry) = list.iter_mut().find(|e| e.0 == other) {
            entry.1 += 1;
        }
    }

    /// Weight of the edge between `a` and `b`; 0 if there is none.
    pub fn weight(&self, a: u32, b: u32) -> u32 {
        self.adj
            .get(a as usize)
            .and_then(|list| list.iter().find(|e| e.0 == b))
            .map_or(0, |e| e.1)
    }

    /// The `k` heaviest neighbours of `node` as `(neighbour, weight)`: heavier
    /// first, equal weights by lower id. Steps: "visit" the node, "scan" each
    /// neighbour, then "pick" each one returned.
    pub fn neighbours(&self, node: u32, k: usize, tracer: &mut impl Tracer) -> Vec<(u32, u32)> {
        let Some(list) = self.adj.get(node as usize) else {
            return Vec::new();
        };
        tracer.step(node, "visit", || format!("book {node}"));
        for &(other, w) in list {
            tracer.step(other, "scan", || format!("{other} weight {w}"));
        }
        let mut sorted = list.clone();
        sorted.sort_unstable_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
        sorted.truncate(k);
        for &(other, w) in &sorted {
            tracer.step(other, "pick", || format!("{other} weight {w}"));
        }
        sorted
    }

    /// Number of edges at `node`; 0 for an unknown node.
    pub fn degree(&self, node: u32) -> usize {
        self.adj.get(node as usize).map_or(0, Vec::len)
    }

    /// Number of distinct edges in the graph.
    pub fn edge_count(&self) -> usize {
        self.edges
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::trace::{Count, Trace};
    use proptest::prelude::*;
    use std::collections::HashMap;

    #[test]
    fn counts_pairs_and_ignores_bad_ids() {
        let mut c = Count::default();
        let mut g = CoGraph::new(4);
        g.add_basket(&[0, 1, 1, 9], &mut c);
        g.add_basket(&[1, 0, 2], &mut c);
        assert_eq!((g.weight(0, 1), g.weight(1, 0)), (2, 2));
        assert_eq!((g.weight(0, 2), g.weight(2, 1), g.weight(0, 3)), (1, 1, 0));
        assert_eq!(
            (g.edge_count(), g.degree(0), g.degree(3), g.degree(99)),
            (3, 2, 0, 0)
        );
        assert_eq!(g.neighbours(0, 1, &mut c), vec![(1, 2)]);
        assert_eq!(g.neighbours(1, 5, &mut c), vec![(0, 2), (2, 1)]);
        assert!(g.neighbours(99, 5, &mut c).is_empty());
    }

    #[test]
    fn trace_of_known_operations() {
        let mut g = CoGraph::new(4);
        let mut t = Trace::new("graph", "add_basket");
        g.add_basket(&[2, 0, 2, 1], &mut t);
        assert_eq!(
            t.actions(),
            [
                "visit", "visit", "visit", "edge-new", "scan", "edge-new", "scan", "edge-new"
            ]
        );
        let mut t = Trace::new("graph", "add_basket");
        g.add_basket(&[0, 1], &mut t);
        assert_eq!(t.actions(), ["visit", "visit", "scan", "edge-inc"]);
        let mut t = Trace::new("graph", "neighbours");
        g.neighbours(0, 1, &mut t);
        assert_eq!(t.actions(), ["visit", "scan", "scan", "pick"]);
        assert_eq!(t.steps[3].node, 1);
    }

    proptest! {
        #[test]
        fn matches_pair_counting(
            n in 1usize..8,
            baskets in prop::collection::vec(prop::collection::vec(0u32..10, 0..6), 0..40),
        ) {
            let mut g = CoGraph::new(n);
            let mut t = Trace::new("graph", "op");
            let mut pairs: HashMap<(u32, u32), u32> = HashMap::new();
            for basket in &baskets {
                g.add_basket(basket, &mut t);
                let mut ids: Vec<u32> = basket.iter().copied().filter(|&i| (i as usize) < n).collect();
                ids.sort_unstable();
                ids.dedup();
                for (i, &a) in ids.iter().enumerate() {
                    for &b in &ids[i + 1..] {
                        *pairs.entry((a, b)).or_default() += 1;
                    }
                }
                prop_assert_eq!(g.edge_count(), pairs.len());
                for a in 0..n as u32 {
                    let mut expected: Vec<(u32, u32)> = pairs.iter()
                        .filter_map(|(&(x, y), &w)| match (x == a, y == a) {
                            (true, _) => Some((y, w)),
                            (_, true) => Some((x, w)),
                            _ => None,
                        })
                        .collect();
                    expected.sort_by(|p, q| q.1.cmp(&p.1).then(p.0.cmp(&q.0)));
                    prop_assert_eq!(g.degree(a), expected.len());
                    for b in 0..n as u32 {
                        let w = pairs.get(&(a.min(b), a.max(b))).copied().unwrap_or(0);
                        prop_assert_eq!(g.weight(a, b), if a == b { 0 } else { w });
                    }
                    for k in [0usize, 1, 3, 20] {
                        let want: Vec<_> = expected.iter().copied().take(k).collect();
                        prop_assert_eq!(g.neighbours(a, k, &mut t), want);
                    }
                }
            }
        }
    }
}
