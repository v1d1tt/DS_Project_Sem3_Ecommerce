//! An AVL tree with subtree sizes (an order-statistic tree).
//!
//! Keys are `(price_cents, book_index)` pairs, unique. Each node stores its
//! height (to stay balanced) and its subtree size (to answer `rank` and
//! `select` in O(log n)). Nodes live in an arena and link by index.

use crate::trace::Tracer;
use serde::Serialize;

/// A key: `(price_cents, book_index)`.
pub type Key = (u32, u32);

/// "No node" in the arena links.
const NIL: u32 = u32::MAX;

#[derive(Debug, Clone)]
struct Node {
    key: Key,
    left: u32,
    right: u32,
    height: u8,
    size: u32,
}

/// An ordered set of keys with rank and select.
#[derive(Debug, Clone)]
pub struct OrderTree {
    nodes: Vec<Node>,
    free: Vec<u32>,
    root: u32,
}

/// One node as the X-ray sees it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct NodeView {
    /// Arena index; stable while the node lives.
    pub id: u32,
    /// The node's key.
    pub key: Key,
    /// Arena index of the left child.
    pub left: Option<u32>,
    /// Arena index of the right child.
    pub right: Option<u32>,
    /// Height of the subtree (a leaf is 1).
    pub height: u8,
    /// Number of keys in the subtree.
    pub size: u32,
}

/// The whole tree as plain data, for drawing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TreeSnapshot {
    /// Arena index of the root, if any.
    pub root: Option<u32>,
    /// Every live node, parents before children.
    pub nodes: Vec<NodeView>,
}

fn opt(i: u32) -> Option<u32> {
    (i != NIL).then_some(i)
}

impl Default for OrderTree {
    fn default() -> Self {
        Self::new()
    }
}

impl OrderTree {
    /// An empty tree.
    pub fn new() -> Self {
        Self {
            nodes: Vec::new(),
            free: Vec::new(),
            root: NIL,
        }
    }

    fn n(&self, i: u32) -> &Node {
        &self.nodes[i as usize]
    }

    fn nm(&mut self, i: u32) -> &mut Node {
        &mut self.nodes[i as usize]
    }

    fn h(&self, i: u32) -> i32 {
        if i == NIL {
            0
        } else {
            i32::from(self.n(i).height)
        }
    }

    fn sz(&self, i: u32) -> u32 {
        if i == NIL { 0 } else { self.n(i).size }
    }

    fn label(&self, i: u32) -> String {
        let k = self.n(i).key;
        format!("{}:{}", k.0, k.1)
    }

    /// Number of keys.
    pub fn len(&self) -> usize {
        self.sz(self.root) as usize
    }

    /// True when the tree has no keys.
    pub fn is_empty(&self) -> bool {
        self.root == NIL
    }

    /// Height of the tree (0 when empty).
    pub fn height(&self) -> usize {
        self.h(self.root) as usize
    }

    /// True when `key` is in the tree. No trace.
    pub fn contains(&self, key: Key) -> bool {
        let mut i = self.root;
        while i != NIL {
            let n = self.n(i);
            if key == n.key {
                return true;
            }
            i = if key < n.key { n.left } else { n.right };
        }
        false
    }

    /// Add a key; false if it was already there. Steps: "visit", "go-left",
    /// "go-right", "insert", "rotate-left", "rotate-right" ("found" on a duplicate).
    pub fn insert(&mut self, key: Key, tracer: &mut impl Tracer) -> bool {
        let mut added = false;
        self.root = self.insert_at(self.root, key, tracer, &mut added);
        added
    }

    /// Remove a key; false if it was not there. Steps: "visit", "go-left",
    /// "go-right", "found", "remove", "rotate-left", "rotate-right".
    pub fn remove(&mut self, key: Key, tracer: &mut impl Tracer) -> bool {
        let mut removed = false;
        self.root = self.remove_at(self.root, key, tracer, &mut removed);
        removed
    }

    /// How many keys are strictly less than `key`. Steps: "visit", "go-left",
    /// "go-right", and "found" if the key is present.
    pub fn rank(&self, key: Key, tracer: &mut impl Tracer) -> usize {
        let (mut i, mut count) = (self.root, 0);
        while i != NIL {
            let n = self.n(i);
            tracer.step(i, "visit", || self.label(i));
            if key < n.key {
                tracer.step(i, "go-left", || self.label(i));
                i = n.left;
            } else if key > n.key {
                count += self.sz(n.left) + 1;
                tracer.step(i, "go-right", || self.label(i));
                i = n.right;
            } else {
                count += self.sz(n.left);
                tracer.step(i, "found", || self.label(i));
                break;
            }
        }
        count as usize
    }

    /// The `k`-th smallest key, counting from 0. Steps: "visit", "go-left",
    /// "go-right", "found".
    pub fn select(&self, k: usize, tracer: &mut impl Tracer) -> Option<Key> {
        if k >= self.len() {
            return None;
        }
        let (mut i, mut k) = (self.root, k as u32);
        loop {
            let n = self.n(i);
            tracer.step(i, "visit", || self.label(i));
            let left = self.sz(n.left);
            if k < left {
                tracer.step(i, "go-left", || self.label(i));
                i = n.left;
            } else if k == left {
                tracer.step(i, "found", || self.label(i));
                return Some(n.key);
            } else {
                k -= left + 1;
                tracer.step(i, "go-right", || self.label(i));
                i = n.right;
            }
        }
    }

    /// All keys from `lo` to `hi`, both included, in order. Only subtrees that
    /// can hold such keys are visited. Steps: "visit", "go-left", "go-right",
    /// "found" for each key returned.
    pub fn range(&self, lo: Key, hi: Key, tracer: &mut impl Tracer) -> Vec<Key> {
        let mut out = Vec::new();
        self.range_at(self.root, lo, hi, &mut out, tracer);
        out
    }

    fn range_at<T: Tracer>(&self, i: u32, lo: Key, hi: Key, out: &mut Vec<Key>, t: &mut T) {
        if i == NIL {
            return;
        }
        let n = self.n(i);
        t.step(i, "visit", || self.label(i));
        if lo < n.key && n.left != NIL {
            t.step(i, "go-left", || self.label(i));
            self.range_at(n.left, lo, hi, out, t);
        }
        if lo <= n.key && n.key <= hi {
            t.step(i, "found", || self.label(i));
            out.push(n.key);
        }
        if n.key < hi && n.right != NIL {
            t.step(i, "go-right", || self.label(i));
            self.range_at(n.right, lo, hi, out, t);
        }
    }

    /// Keys in ascending order.
    pub fn iter(&self) -> impl Iterator<Item = Key> + '_ {
        let mut stack = Vec::new();
        let mut cur = self.root;
        std::iter::from_fn(move || {
            while cur != NIL {
                stack.push(cur);
                cur = self.n(cur).left;
            }
            let i = stack.pop()?;
            cur = self.n(i).right;
            Some(self.n(i).key)
        })
    }

    /// The tree as plain data for the X-ray.
    pub fn snapshot(&self) -> TreeSnapshot {
        let mut nodes = Vec::with_capacity(self.len());
        let mut stack = vec![self.root];
        while let Some(i) = stack.pop() {
            if i == NIL {
                continue;
            }
            let n = self.n(i);
            nodes.push(NodeView {
                id: i,
                key: n.key,
                left: opt(n.left),
                right: opt(n.right),
                height: n.height,
                size: n.size,
            });
            stack.push(n.right);
            stack.push(n.left);
        }
        TreeSnapshot {
            root: opt(self.root),
            nodes,
        }
    }

    fn alloc(&mut self, key: Key) -> u32 {
        let node = Node {
            key,
            left: NIL,
            right: NIL,
            height: 1,
            size: 1,
        };
        if let Some(i) = self.free.pop() {
            self.nodes[i as usize] = node;
            i
        } else {
            self.nodes.push(node);
            (self.nodes.len() - 1) as u32
        }
    }

    /// Recompute height and size of `i` from its children.
    fn update(&mut self, i: u32) {
        let (l, r) = (self.n(i).left, self.n(i).right);
        let height = 1 + self.h(l).max(self.h(r));
        let size = 1 + self.sz(l) + self.sz(r);
        let n = self.nm(i);
        n.height = height as u8;
        n.size = size;
    }

    fn rotate_right<T: Tracer>(&mut self, y: u32, t: &mut T) -> u32 {
        t.step(y, "rotate-right", || self.label(y));
        let x = self.n(y).left;
        self.nm(y).left = self.n(x).right;
        self.nm(x).right = y;
        self.update(y);
        self.update(x);
        x
    }

    fn rotate_left<T: Tracer>(&mut self, x: u32, t: &mut T) -> u32 {
        t.step(x, "rotate-left", || self.label(x));
        let y = self.n(x).right;
        self.nm(x).right = self.n(y).left;
        self.nm(y).left = x;
        self.update(x);
        self.update(y);
        y
    }

    /// Fix the height, size and balance of `i`; return the new subtree root.
    fn rebalance<T: Tracer>(&mut self, i: u32, t: &mut T) -> u32 {
        self.update(i);
        let (l, r) = (self.n(i).left, self.n(i).right);
        let balance = self.h(l) - self.h(r);
        if balance > 1 {
            if self.h(self.n(l).left) < self.h(self.n(l).right) {
                let new_left = self.rotate_left(l, t);
                self.nm(i).left = new_left;
            }
            self.rotate_right(i, t)
        } else if balance < -1 {
            if self.h(self.n(r).right) < self.h(self.n(r).left) {
                let new_right = self.rotate_right(r, t);
                self.nm(i).right = new_right;
            }
            self.rotate_left(i, t)
        } else {
            i
        }
    }

    fn insert_at<T: Tracer>(&mut self, i: u32, key: Key, t: &mut T, added: &mut bool) -> u32 {
        if i == NIL {
            let new = self.alloc(key);
            t.step(new, "insert", || self.label(new));
            *added = true;
            return new;
        }
        t.step(i, "visit", || self.label(i));
        let at = self.n(i).key;
        if key < at {
            t.step(i, "go-left", || self.label(i));
            let child = self.insert_at(self.n(i).left, key, t, added);
            self.nm(i).left = child;
        } else if key > at {
            t.step(i, "go-right", || self.label(i));
            let child = self.insert_at(self.n(i).right, key, t, added);
            self.nm(i).right = child;
        } else {
            t.step(i, "found", || self.label(i));
            return i;
        }
        self.rebalance(i, t)
    }

    fn remove_at<T: Tracer>(&mut self, i: u32, key: Key, t: &mut T, removed: &mut bool) -> u32 {
        if i == NIL {
            return NIL;
        }
        t.step(i, "visit", || self.label(i));
        let (at, left, right) = (self.n(i).key, self.n(i).left, self.n(i).right);
        if key < at {
            t.step(i, "go-left", || self.label(i));
            let child = self.remove_at(left, key, t, removed);
            self.nm(i).left = child;
        } else if key > at {
            t.step(i, "go-right", || self.label(i));
            let child = self.remove_at(right, key, t, removed);
            self.nm(i).right = child;
        } else {
            t.step(i, "found", || self.label(i));
            *removed = true;
            t.step(i, "remove", || self.label(i));
            self.free.push(i);
            if left == NIL || right == NIL {
                return if left == NIL { right } else { left };
            }
            // Two children: the smallest node of the right side takes this place.
            let (new_right, successor) = self.detach_min(right, t);
            self.nm(successor).left = left;
            self.nm(successor).right = new_right;
            return self.rebalance(successor, t);
        }
        self.rebalance(i, t)
    }

    /// Cut the smallest node out of the subtree at `i`.
    /// Returns the new subtree root and the cut node.
    fn detach_min<T: Tracer>(&mut self, i: u32, t: &mut T) -> (u32, u32) {
        t.step(i, "visit", || self.label(i));
        let left = self.n(i).left;
        if left == NIL {
            return (self.n(i).right, i);
        }
        t.step(i, "go-left", || self.label(i));
        let (new_left, min) = self.detach_min(left, t);
        self.nm(i).left = new_left;
        (self.rebalance(i, t), min)
    }

    /// Check every AVL rule and arena rule; used by tests.
    #[cfg(test)]
    fn assert_invariants(&self) {
        fn walk(t: &OrderTree, i: u32, live: &mut usize) -> (i32, u32) {
            if i == NIL {
                return (0, 0);
            }
            *live += 1;
            let n = t.n(i);
            let (lh, ls) = walk(t, n.left, live);
            let (rh, rs) = walk(t, n.right, live);
            assert!((lh - rh).abs() <= 1, "unbalanced at node {i}");
            assert_eq!(i32::from(n.height), 1 + lh.max(rh), "height at node {i}");
            assert_eq!(n.size, 1 + ls + rs, "size at node {i}");
            (i32::from(n.height), n.size)
        }
        let mut live = 0;
        walk(self, self.root, &mut live);
        assert_eq!(live, self.len());
        assert_eq!(live + self.free.len(), self.nodes.len(), "arena leak");
        let keys: Vec<Key> = self.iter().collect();
        assert!(
            keys.windows(2).all(|w| w[0] < w[1]),
            "keys not strictly ascending"
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::trace::{Count, Trace};
    use proptest::prelude::*;
    use std::collections::BTreeSet;

    #[test]
    fn basic_operations() {
        let mut c = Count::default();
        let mut t = OrderTree::new();
        assert!(t.is_empty() && t.select(0, &mut c).is_none());
        for p in [50, 20, 70, 10, 30, 60, 80] {
            assert!(t.insert((p, 0), &mut c));
        }
        assert!(!t.insert((50, 0), &mut c));
        assert_eq!((t.len(), t.height()), (7, 3));
        assert!(t.contains((30, 0)) && !t.contains((30, 1)));
        assert_eq!(t.rank((60, 0), &mut c), 4);
        assert_eq!(t.rank((65, 0), &mut c), 5);
        assert_eq!(t.select(2, &mut c), Some((30, 0)));
        assert_eq!(
            t.range((25, 0), (70, 0), &mut c),
            [(30, 0), (50, 0), (60, 0), (70, 0)]
        );
        assert!(t.remove((50, 0), &mut c) && !t.remove((50, 0), &mut c));
        assert_eq!(t.iter().count(), 6);
        t.assert_invariants();
    }

    #[test]
    fn ascending_inserts_stay_balanced_and_reuse_freed_slots() {
        let mut c = Count::default();
        let mut t = OrderTree::new();
        for i in 0..1000 {
            t.insert((i, 0), &mut c);
        }
        assert!(t.height() <= 11);
        for i in 0..1000 {
            t.remove((i, 0), &mut c);
        }
        assert!(t.is_empty());
        t.insert((1, 1), &mut c);
        assert_eq!(t.nodes.len(), 1000);
        t.assert_invariants();
    }

    #[test]
    fn snapshot_describes_the_tree() {
        let mut c = Count::default();
        let mut t = OrderTree::new();
        for p in [2, 1, 3] {
            t.insert((p, 0), &mut c);
        }
        let s = t.snapshot();
        assert_eq!((s.root, s.nodes.len()), (Some(0), 3));
        assert_eq!(
            s.nodes[0],
            NodeView {
                id: 0,
                key: (2, 0),
                left: Some(1),
                right: Some(2),
                height: 2,
                size: 3
            }
        );
        assert!(serde_json::to_string(&s).unwrap().contains("\"root\":0"));
    }

    #[test]
    fn trace_of_known_operations() {
        let mut t = OrderTree::new();
        let mut tr = Trace::new("avl", "insert");
        for p in [1, 2, 3] {
            t.insert((p, 0), &mut tr);
        }
        assert_eq!(
            tr.actions(),
            [
                "insert",
                "visit",
                "go-right",
                "insert",
                "visit",
                "go-right",
                "visit",
                "go-right",
                "insert",
                "rotate-left"
            ]
        );
        let mut tr = Trace::new("avl", "rank");
        assert_eq!(t.rank((3, 0), &mut tr), 2);
        assert_eq!(tr.actions(), ["visit", "go-right", "visit", "found"]);
        let mut tr = Trace::new("avl", "range");
        t.range((2, 0), (9, 0), &mut tr);
        assert_eq!(
            tr.actions(),
            ["visit", "found", "go-right", "visit", "found"]
        );
    }

    #[derive(Debug, Clone)]
    enum Op {
        Insert(Key),
        Remove(Key),
        Rank(Key),
        Select(usize),
        Range(Key, Key),
    }

    fn key() -> impl Strategy<Value = Key> {
        (0u32..12, 0u32..3)
    }

    proptest! {
        #[test]
        fn matches_btreeset(ops in prop::collection::vec(prop_oneof![
            key().prop_map(Op::Insert),
            key().prop_map(Op::Remove),
            key().prop_map(Op::Rank),
            (0usize..40).prop_map(Op::Select),
            (key(), key()).prop_map(|(a, b)| Op::Range(a, b)),
        ], 0..400)) {
            let mut tree = OrderTree::new();
            let mut model = BTreeSet::new();
            let mut tr = Trace::new("avl", "op");
            for op in ops {
                match op {
                    Op::Insert(k) => prop_assert_eq!(tree.insert(k, &mut tr), model.insert(k)),
                    Op::Remove(k) => prop_assert_eq!(tree.remove(k, &mut tr), model.remove(&k)),
                    Op::Rank(k) => prop_assert_eq!(tree.rank(k, &mut tr), model.range(..k).count()),
                    Op::Select(i) => prop_assert_eq!(tree.select(i, &mut tr), model.iter().nth(i).copied()),
                    Op::Range(lo, hi) => {
                        let want: Vec<Key> = if lo <= hi { model.range(lo..=hi).copied().collect() } else { vec![] };
                        prop_assert_eq!(tree.range(lo, hi, &mut tr), want);
                    }
                }
                prop_assert_eq!(tree.len(), model.len());
                prop_assert_eq!(tree.iter().collect::<Vec<_>>(), model.iter().copied().collect::<Vec<_>>());
                tree.assert_invariants();
            }
        }
    }
}
