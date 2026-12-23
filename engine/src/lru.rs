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
    nodes: Vec<Option<Node<K, V>>>,
    free: Vec<usize>,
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
            free: Vec::new(),
            head: NIL,
            tail: NIL,
            capacity,
        }
    }

    /// Look up a key and make it the most recent.
    pub fn get(&mut self, key: &K) -> Option<&V> {
        let &i = self.map.get(key)?;
        self.touch(i);
        Some(&self.node(i).value)
    }

    /// Look up a key without changing the order.
    pub fn peek(&self, key: &K) -> Option<&V> {
        self.map.get(key).map(|&i| &self.node(i).value)
    }

    /// Insert or update an entry and make it the most recent. Returns the
    /// entry that was evicted to make room, if any.
    pub fn put(&mut self, key: K, value: V) -> Option<(K, V)> {
        if let Some(&i) = self.map.get(&key) {
            self.node_mut(i).value = value;
            self.touch(i);
            return None;
        }
        let mut evicted = None;
        if self.map.len() == self.capacity {
            let t = self.tail;
            self.unlink(t);
            let old = self.release(t);
            self.map.remove(&old.key);
            evicted = Some((old.key, old.value));
        }
        let node = Node {
            key: key.clone(),
            value,
            prev: NIL,
            next: NIL,
        };
        let i = match self.free.pop() {
            Some(i) => {
                self.nodes[i] = Some(node);
                i
            }
            None => {
                self.nodes.push(Some(node));
                self.nodes.len() - 1
            }
        };
        self.map.insert(key, i);
        self.push_front(i);
        evicted
    }

    /// Remove an entry.
    pub fn remove(&mut self, key: &K) -> Option<V> {
        let i = self.map.remove(key)?;
        self.unlink(i);
        Some(self.release(i).value)
    }

    /// Number of entries.
    pub fn len(&self) -> usize {
        self.map.len()
    }

    /// True when the cache holds nothing.
    pub fn is_empty(&self) -> bool {
        self.map.is_empty()
    }

    /// All keys, most recently used first.
    pub fn keys_mru(&self) -> Vec<K> {
        let mut keys = Vec::with_capacity(self.len());
        let mut i = self.head;
        while i != NIL {
            keys.push(self.node(i).key.clone());
            i = self.node(i).next;
        }
        keys
    }

    fn node(&self, i: usize) -> &Node<K, V> {
        self.nodes[i].as_ref().expect("linked node is live")
    }

    fn node_mut(&mut self, i: usize) -> &mut Node<K, V> {
        self.nodes[i].as_mut().expect("linked node is live")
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
        let (prev, next) = (self.node(i).prev, self.node(i).next);
        if prev == NIL {
            self.head = next;
        } else {
            self.node_mut(prev).next = next;
        }
        if next == NIL {
            self.tail = prev;
        } else {
            self.node_mut(next).prev = prev;
        }
    }

    /// Link node `i` in as the new head.
    fn push_front(&mut self, i: usize) {
        let old = self.head;
        let n = self.node_mut(i);
        n.prev = NIL;
        n.next = old;
        if old == NIL {
            self.tail = i;
        } else {
            self.node_mut(old).prev = i;
        }
        self.head = i;
    }

    /// Take node `i` out of the arena and put its slot on the free list.
    fn release(&mut self, i: usize) -> Node<K, V> {
        self.free.push(i);
        self.nodes[i].take().expect("released node is live")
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
        assert_eq!(lru.put("a", 1), None);
        assert_eq!(lru.put("b", 2), None);
        assert_eq!(lru.get(&"a"), Some(&1));
        assert_eq!(lru.put("c", 3), Some(("b", 2)));
        assert_eq!(lru.keys_mru(), ["c", "a"]);
        assert_eq!(lru.peek(&"b"), None);
        assert_eq!(lru.remove(&"a"), Some(1));
        assert_eq!((lru.len(), lru.is_empty()), (1, false));
    }

    #[test]
    fn capacity_one_replaces_the_only_entry() {
        let mut lru = Lru::new(1);
        lru.put(1, 'x');
        assert_eq!(lru.put(2, 'y'), Some((1, 'x')));
        assert_eq!(lru.put(2, 'z'), None);
        assert_eq!(lru.peek(&2), Some(&'z'));
    }

    #[derive(Debug, Clone)]
    enum Op {
        Get(u8),
        Put(u8, u8),
        Remove(u8),
        Peek(u8),
    }

    proptest! {
        #[test]
        fn matches_deque_model(
            cap in 1usize..6,
            ops in prop::collection::vec(prop_oneof![
                (0u8..8).prop_map(Op::Get),
                (0u8..8, any::<u8>()).prop_map(|(k, v)| Op::Put(k, v)),
                (0u8..8).prop_map(Op::Remove),
                (0u8..8).prop_map(Op::Peek),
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
                        let mut evicted = None;
                        if let Some(p) = model.iter().position(|e| e.0 == k) {
                            model.remove(p);
                        } else if model.len() == cap {
                            evicted = model.pop_back();
                        }
                        model.push_front((k, v));
                        prop_assert_eq!(mine.put(k, v), evicted);
                    }
                    Op::Remove(k) => {
                        let expected = model.iter().position(|e| e.0 == k)
                            .map(|p| model.remove(p).unwrap().1);
                        prop_assert_eq!(mine.remove(&k), expected);
                    }
                    Op::Peek(k) => {
                        let expected = model.iter().find(|e| e.0 == k).map(|e| e.1);
                        prop_assert_eq!(mine.peek(&k).copied(), expected);
                    }
                }
                prop_assert_eq!(mine.len(), model.len());
                prop_assert_eq!(mine.keys_mru(), model.iter().map(|e| e.0).collect::<Vec<_>>());
                // The tail must point at the oldest entry, so links are consistent both ways.
                prop_assert_eq!(mine.tail == NIL, model.is_empty());
                if let Some(&(k, _)) = model.back() {
                    prop_assert_eq!(&mine.node(mine.tail).key, &k);
                }
                prop_assert!(mine.nodes.len() <= cap);
            }
        }
    }
}
