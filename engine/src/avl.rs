//! An AVL tree with subtree sizes (an order-statistic tree).
//!
//! Keys are `(value, product)` pairs, unique: a price or a length and the product
//! that has it. Each node stores its height (to stay balanced) and its subtree
//! size, so `rank` can say how many products are below a value in O(log n).
//! That is how a price slider gets its bars without a walk over the store.
//! Nodes live in an arena and link by index.

/// A key: `(value, product)`.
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

    /// Add a key; false if it was already there.
    pub fn insert(&mut self, key: Key) -> bool {
        let mut added = false;
        self.root = self.insert_at(self.root, key, &mut added);
        added
    }

    /// Remove a key; false if it was not there.
    pub fn remove(&mut self, key: Key) -> bool {
        let mut removed = false;
        self.root = self.remove_at(self.root, key, &mut removed);
        removed
    }

    /// How many keys are strictly less than `key`.
    pub fn rank(&self, key: Key) -> usize {
        let (mut i, mut count) = (self.root, 0);
        while i != NIL {
            let n = self.n(i);
            if key < n.key {
                i = n.left;
            } else if key > n.key {
                count += self.sz(n.left) + 1;
                i = n.right;
            } else {
                count += self.sz(n.left);
                break;
            }
        }
        count as usize
    }

    /// The `k`-th smallest key, counting from 0.
    pub fn select(&self, k: usize) -> Option<Key> {
        if k >= self.len() {
            return None;
        }
        let (mut i, mut k) = (self.root, k as u32);
        loop {
            let n = self.n(i);
            let left = self.sz(n.left);
            if k < left {
                i = n.left;
            } else if k == left {
                return Some(n.key);
            } else {
                k -= left + 1;
                i = n.right;
            }
        }
    }

    /// Call `each` with every key from `lo` to `hi`, both included, in order.
    /// Only subtrees that can hold such keys are visited.
    pub fn range(&self, lo: Key, hi: Key, each: &mut impl FnMut(Key)) {
        self.range_at(self.root, lo, hi, each);
    }

    fn range_at(&self, i: u32, lo: Key, hi: Key, each: &mut impl FnMut(Key)) {
        if i == NIL {
            return;
        }
        let n = self.n(i);
        if lo < n.key {
            self.range_at(n.left, lo, hi, each);
        }
        if lo <= n.key && n.key <= hi {
            each(n.key);
        }
        if n.key < hi {
            self.range_at(n.right, lo, hi, each);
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

    fn rotate_right(&mut self, y: u32) -> u32 {
        let x = self.n(y).left;
        self.nm(y).left = self.n(x).right;
        self.nm(x).right = y;
        self.update(y);
        self.update(x);
        x
    }

    fn rotate_left(&mut self, x: u32) -> u32 {
        let y = self.n(x).right;
        self.nm(x).right = self.n(y).left;
        self.nm(y).left = x;
        self.update(x);
        self.update(y);
        y
    }

    /// Fix the height, size and balance of `i`; return the new subtree root.
    fn rebalance(&mut self, i: u32) -> u32 {
        self.update(i);
        let (l, r) = (self.n(i).left, self.n(i).right);
        let balance = self.h(l) - self.h(r);
        if balance > 1 {
            if self.h(self.n(l).left) < self.h(self.n(l).right) {
                let new_left = self.rotate_left(l);
                self.nm(i).left = new_left;
            }
            self.rotate_right(i)
        } else if balance < -1 {
            if self.h(self.n(r).right) < self.h(self.n(r).left) {
                let new_right = self.rotate_right(r);
                self.nm(i).right = new_right;
            }
            self.rotate_left(i)
        } else {
            i
        }
    }

    fn insert_at(&mut self, i: u32, key: Key, added: &mut bool) -> u32 {
        if i == NIL {
            let new = self.alloc(key);
            *added = true;
            return new;
        }
        let at = self.n(i).key;
        if key < at {
            let child = self.insert_at(self.n(i).left, key, added);
            self.nm(i).left = child;
        } else if key > at {
            let child = self.insert_at(self.n(i).right, key, added);
            self.nm(i).right = child;
        } else {
            return i;
        }
        self.rebalance(i)
    }

    fn remove_at(&mut self, i: u32, key: Key, removed: &mut bool) -> u32 {
        if i == NIL {
            return NIL;
        }
        let (at, left, right) = (self.n(i).key, self.n(i).left, self.n(i).right);
        if key < at {
            let child = self.remove_at(left, key, removed);
            self.nm(i).left = child;
        } else if key > at {
            let child = self.remove_at(right, key, removed);
            self.nm(i).right = child;
        } else {
            *removed = true;
            self.free.push(i);
            if left == NIL || right == NIL {
                return if left == NIL { right } else { left };
            }
            // Two children: the smallest node of the right side takes this place.
            let (new_right, successor) = self.detach_min(right);
            self.nm(successor).left = left;
            self.nm(successor).right = new_right;
            return self.rebalance(successor);
        }
        self.rebalance(i)
    }

    /// Cut the smallest node out of the subtree at `i`.
    /// Returns the new subtree root and the cut node.
    fn detach_min(&mut self, i: u32) -> (u32, u32) {
        let left = self.n(i).left;
        if left == NIL {
            return (self.n(i).right, i);
        }
        let (new_left, min) = self.detach_min(left);
        self.nm(i).left = new_left;
        (self.rebalance(i), min)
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
    use proptest::prelude::*;
    use std::collections::BTreeSet;

    fn range(t: &OrderTree, lo: Key, hi: Key) -> Vec<Key> {
        let mut out = Vec::new();
        t.range(lo, hi, &mut |k| out.push(k));
        out
    }

    #[test]
    fn basic_operations() {
        let mut t = OrderTree::new();
        assert!(t.is_empty() && t.select(0).is_none());
        for p in [50, 20, 70, 10, 30, 60, 80] {
            assert!(t.insert((p, 0)));
        }
        assert!(!t.insert((50, 0)));
        assert_eq!((t.len(), t.height()), (7, 3));
        assert_eq!(t.rank((60, 0)), 4);
        assert_eq!(t.rank((65, 0)), 5);
        assert_eq!(t.select(2), Some((30, 0)));
        assert_eq!(
            range(&t, (25, 0), (70, 0)),
            [(30, 0), (50, 0), (60, 0), (70, 0)]
        );
        assert!(t.remove((50, 0)) && !t.remove((50, 0)));
        assert_eq!(t.iter().count(), 6);
        t.assert_invariants();
    }

    #[test]
    fn ascending_inserts_stay_balanced_and_reuse_freed_slots() {
        let mut t = OrderTree::new();
        for i in 0..1000 {
            t.insert((i, 0));
        }
        assert!(t.height() <= 11);
        for i in 0..1000 {
            t.remove((i, 0));
        }
        assert!(t.is_empty());
        t.insert((1, 1));
        assert_eq!(t.nodes.len(), 1000);
        t.assert_invariants();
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
            for op in ops {
                match op {
                    Op::Insert(k) => prop_assert_eq!(tree.insert(k), model.insert(k)),
                    Op::Remove(k) => prop_assert_eq!(tree.remove(k), model.remove(&k)),
                    Op::Rank(k) => prop_assert_eq!(tree.rank(k), model.range(..k).count()),
                    Op::Select(i) => prop_assert_eq!(tree.select(i), model.iter().nth(i).copied()),
                    Op::Range(lo, hi) => {
                        let want: Vec<Key> = if lo <= hi { model.range(lo..=hi).copied().collect() } else { vec![] };
                        prop_assert_eq!(range(&tree, lo, hi), want);
                    }
                }
                prop_assert_eq!(tree.len(), model.len());
                prop_assert_eq!(tree.iter().collect::<Vec<_>>(), model.iter().copied().collect::<Vec<_>>());
                tree.assert_invariants();
            }
        }
    }
}
