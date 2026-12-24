//! A least-recently-used cache: a hash map for lookup plus a doubly linked
//! list, kept in an arena, for recency order.
//!
//! The list runs from the most recently used entry (head) to the least
//! recently used one (tail). Nodes link to each other by arena index. The shop
//! uses it twice: for the products a visitor looked at last, and for listings that
//! were just asked for.

use std::collections::HashMap;
use std::hash::Hash;

/// Marks "no node" in the list links.
const NIL: usize = usize::MAX;

#[derive(Debug, Clone)]
struct Node<K, V> {
    key: K,
    value: V,
    prev: usize,
    next: usize,
}

/// A cache that holds at most `capacity` entries and drops the least recently used.
#[derive(Debug, Clone)]
pub struct Lru<K: Eq + Hash + Clone, V> {
    map: HashMap<K, usize>,
    nodes: Vec<Node<K, V>>,
    head: usize,
    tail: usize,
    capacity: usize,
}

impl<K: Eq + Hash + Clone, V> Lru<K, V> {
    /// A cache for `capacity` entries. Panics if `capacity` is 0.
    pub fn new(capacity: usize) -> Self {
        assert!(capacity >= 1, "an Lru needs capacity of at least 1");
        Self {
            map: HashMap::new(),
            nodes: Vec::new(),
            head: NIL,
            tail: NIL,
            capacity,
        }
    }

    /// Look up a key and make it the most recent.
    pub fn get(&mut self, key: &K) -> Option<&V> {
        let &i = self.map.get(key)?;
        self.touch(i);
        Some(&self.nodes[i].value)
    }

    /// Insert or update an entry and make it the most recent. A full cache drops
    /// the entry that was not used for the longest time.
    pub fn put(&mut self, key: K, value: V) {
        if let Some(&i) = self.map.get(&key) {
            self.nodes[i].value = value;
            self.touch(i);
            return;
        }
        let node = Node {
            key: key.clone(),
            value,
            prev: NIL,
            next: NIL,
        };
        let i = if self.nodes.len() < self.capacity {
            self.nodes.push(node);
            self.nodes.len() - 1
        } else {
            let i = self.tail;
            self.unlink(i);
            self.map.remove(&self.nodes[i].key);
            self.nodes[i] = node;
            i
        };
        self.map.insert(key, i);
        self.push_front(i);
    }

    /// All keys, most recently used first.
    pub fn keys_mru(&self) -> Vec<K> {
        let mut keys = Vec::with_capacity(self.nodes.len());
        let mut i = self.head;
        while i != NIL {
            keys.push(self.nodes[i].key.clone());
            i = self.nodes[i].next;
        }
        keys
    }

    /// Move node `i` to the front.
    fn touch(&mut self, i: usize) {
        if self.head != i {
            self.unlink(i);
            self.push_front(i);
        }
    }

    /// Cut node `i` out of the list.
    fn unlink(&mut self, i: usize) {
        let (prev, next) = (self.nodes[i].prev, self.nodes[i].next);
        if prev == NIL {
            self.head = next;
        } else {
            self.nodes[prev].next = next;
        }
        if next == NIL {
            self.tail = prev;
        } else {
            self.nodes[next].prev = prev;
        }
    }

    /// Link node `i` in as the new head.
    fn push_front(&mut self, i: usize) {
        let old = self.head;
        let n = &mut self.nodes[i];
        n.prev = NIL;
        n.next = old;
        if old == NIL {
            self.tail = i;
        } else {
            self.nodes[old].prev = i;
        }
        self.head = i;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    use std::collections::VecDeque;

    #[test]
    fn evicts_least_recently_used() {
        let mut lru = Lru::new(2);
        lru.put("a", 1);
        lru.put("b", 2);
        assert_eq!(lru.get(&"a"), Some(&1));
        lru.put("c", 3);
        assert_eq!(lru.keys_mru(), ["c", "a"]);
        assert_eq!(lru.get(&"b"), None);
    }

    #[test]
    fn capacity_one_replaces_the_only_entry() {
        let mut lru = Lru::new(1);
        for (key, value) in [(1, 'x'), (2, 'y'), (2, 'z')] {
            lru.put(key, value);
        }
        assert_eq!(lru.get(&1), None);
        assert_eq!(lru.keys_mru(), [2]);
        assert_eq!(lru.get(&2), Some(&'z'));
    }

    #[derive(Debug, Clone)]
    enum Op {
        Get(u8),
        Put(u8, u8),
    }

    proptest! {
        #[test]
        fn matches_deque_model(
            cap in 1usize..6,
            ops in prop::collection::vec(prop_oneof![
                (0u8..8).prop_map(Op::Get),
                (0u8..8, any::<u8>()).prop_map(|(k, v)| Op::Put(k, v)),
            ], 0..300),
        ) {
            let mut mine = Lru::new(cap);
            // Front of the deque is the most recently used entry.
            let mut model: VecDeque<(u8, u8)> = VecDeque::new();
            for op in ops {
                match op {
                    Op::Get(k) => {
                        let pos = model.iter().position(|e| e.0 == k);
                        let expected = pos.map(|p| {
                            let e = model.remove(p).unwrap();
                            model.push_front(e);
                            e.1
                        });
                        prop_assert_eq!(mine.get(&k).copied(), expected);
                    }
                    Op::Put(k, v) => {
                        model.retain(|e| e.0 != k);
                        model.push_front((k, v));
                        model.truncate(cap);
                        mine.put(k, v);
                    }
                }
                prop_assert_eq!(mine.map.len(), model.len());
                prop_assert_eq!(mine.keys_mru(), model.iter().map(|e| e.0).collect::<Vec<_>>());
                // The tail must point at the oldest entry, so links are consistent both ways.
                prop_assert_eq!(mine.tail == NIL, model.is_empty());
                if let Some(&(k, _)) = model.back() {
                    prop_assert_eq!(&mine.nodes[mine.tail].key, &k);
                }
                prop_assert!(mine.nodes.len() <= cap);
            }
        }
    }
}
