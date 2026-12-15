//! A trie over words, for search as you type.
//!
//! Every word of a book's title, author, translator, culture and kind is
//! inserted once per book. A node knows which books have a word ending there
//! (with the best field weight for that book) and the most common word in its
//! subtree, so the search box can offer an inline completion in O(prefix).
//!
//! Children are kept in a small sorted `Vec<(char, u32)>`: fan-out is low, so
//! a binary search over a few entries beats a hash map in time and memory.

use crate::trace::Tracer;

/// How strongly a word matched a book: title words beat author words beat
/// culture or kind words.
pub type Weight = u8;

#[derive(Debug, Clone, Default)]
struct Node {
    ch: char,
    children: Vec<(char, u32)>,
    /// Books whose word ends here, with the best weight seen for each.
    books: Vec<(u32, Weight)>,
    /// The word that ends here, kept for completions.
    word: Option<Box<str>>,
    /// Most common word in this subtree: (number of books, terminal node).
    best: Option<(u32, u32)>,
}

#[derive(Debug, Clone)]
pub struct Trie {
    nodes: Vec<Node>,
    words: usize,
}

impl Default for Trie {
    fn default() -> Self {
        Self::new()
    }
}

/// Lower-case a word and fold the accents found in the catalog to plain
/// letters, so "Hávamál" is found by typing "hava".
pub fn normalize(word: &str) -> String {
    let mut out = String::with_capacity(word.len());
    for c in word.chars().flat_map(char::to_lowercase) {
        let folded = match c {
            'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' | 'ā' => 'a',
            'ç' | 'č' => 'c',
            'è' | 'é' | 'ê' | 'ë' | 'ē' => 'e',
            'ì' | 'í' | 'î' | 'ï' | 'ī' => 'i',
            'ñ' | 'ṇ' => 'n',
            'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ø' | 'ō' => 'o',
            'ù' | 'ú' | 'û' | 'ü' | 'ū' => 'u',
            'ý' | 'ÿ' => 'y',
            'ś' | 'š' | 'ṣ' => 's',
            'ð' => 'd',
            'þ' => 't',
            'æ' => 'a',
            other => other,
        };
        out.push(folded);
    }
    out
}

/// Split text into normalized words of letters and digits.
pub fn words(text: &str) -> impl Iterator<Item = String> + '_ {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(normalize)
}

impl Trie {
    pub fn new() -> Self {
        Self {
            nodes: vec![Node::default()],
            words: 0,
        }
    }

    /// Number of nodes, root included.
    pub fn node_count(&self) -> usize {
        self.nodes.len()
    }

    /// Number of distinct words stored.
    pub fn word_count(&self) -> usize {
        self.words
    }

    fn child(&self, node: u32, ch: char) -> Option<u32> {
        let kids = &self.nodes[node as usize].children;
        kids.binary_search_by(|(c, _)| c.cmp(&ch))
            .ok()
            .map(|i| kids[i].1)
    }

    /// Insert `word` (already normalized) for `book` with `weight`.
    pub fn insert(&mut self, word: &str, book: u32, weight: Weight, tracer: &mut impl Tracer) {
        if word.is_empty() {
            return;
        }
        let mut path = Vec::with_capacity(word.len() + 1);
        let mut node = 0u32;
        path.push(node);
        for ch in word.chars() {
            node = match self.child(node, ch) {
                Some(next) => {
                    tracer.step(next, "walk", || ch.to_string());
                    next
                }
                None => {
                    let id = self.nodes.len() as u32;
                    self.nodes.push(Node {
                        ch,
                        ..Node::default()
                    });
                    let kids = &mut self.nodes[node as usize].children;
                    let at = kids.partition_point(|(c, _)| *c < ch);
                    kids.insert(at, (ch, id));
                    tracer.step(id, "create", || ch.to_string());
                    id
                }
            };
            path.push(node);
        }
        let end = &mut self.nodes[node as usize];
        if end.word.is_none() {
            end.word = Some(word.into());
            self.words += 1;
        }
        match end.books.iter_mut().find(|(b, _)| *b == book) {
            Some((_, w)) => *w = (*w).max(weight),
            None => end.books.push((book, weight)),
        }
        tracer.step(node, "mark", || word.to_string());

        // Push the new count of this word up the path, so each ancestor keeps
        // its most common word. Ties go to the shorter, then alphabetically
        // smaller word, so completions are stable.
        let count = self.nodes[node as usize].books.len() as u32;
        for &n in path.iter().rev() {
            let better = match self.nodes[n as usize].best {
                None => true,
                Some((c, t)) => t == node || self.beats(count, node, c, t),
            };
            if better {
                self.nodes[n as usize].best = Some((count, node));
            }
        }
    }

    fn beats(&self, count: u32, node: u32, other_count: u32, other: u32) -> bool {
        if count != other_count {
            return count > other_count;
        }
        let a = self.nodes[node as usize].word.as_deref().unwrap_or("");
        let b = self.nodes[other as usize].word.as_deref().unwrap_or("");
        (a.len(), a) < (b.len(), b)
    }

    /// Walk to the node for `prefix`, tracing each letter.
    pub fn find(&self, prefix: &str, tracer: &mut impl Tracer) -> Option<u32> {
        let mut node = 0u32;
        for ch in prefix.chars() {
            match self.child(node, ch) {
                Some(next) => {
                    tracer.step(next, "walk", || ch.to_string());
                    node = next;
                }
                None => {
                    tracer.step(node, "missing", || ch.to_string());
                    return None;
                }
            }
        }
        Some(node)
    }

    /// The most common word that starts with `prefix`, if any.
    pub fn complete(&self, prefix: &str, tracer: &mut impl Tracer) -> Option<&str> {
        let node = self.find(prefix, tracer)?;
        let (_, end) = self.nodes[node as usize].best?;
        tracer.step(end, "best", || {
            self.nodes[end as usize]
                .word
                .as_deref()
                .unwrap_or("")
                .to_string()
        });
        self.nodes[end as usize].word.as_deref()
    }

    /// Every (book, weight) under the node for `prefix`. A book reached by
    /// several words keeps its best weight. `exact` marks books whose word is
    /// exactly `prefix`. Visits every node of the subtree once.
    pub fn collect(&self, prefix: &str, tracer: &mut impl Tracer) -> Vec<Hit> {
        let Some(start) = self.find(prefix, tracer) else {
            return Vec::new();
        };
        let mut hits: Vec<Hit> = Vec::new();
        let mut stack = vec![start];
        while let Some(n) = stack.pop() {
            let node = &self.nodes[n as usize];
            if node.word.is_some() {
                tracer.step(n, "collect", || {
                    node.word.as_deref().unwrap_or("").to_string()
                });
                let exact = n == start;
                for &(book, weight) in &node.books {
                    match hits.iter_mut().find(|h| h.book == book) {
                        Some(h) => {
                            h.weight = h.weight.max(weight);
                            h.exact |= exact;
                        }
                        None => hits.push(Hit {
                            book,
                            weight,
                            exact,
                        }),
                    }
                }
            } else {
                tracer.step(n, "pass", || node.ch.to_string());
            }
            stack.extend(node.children.iter().rev().map(|&(_, c)| c));
        }
        hits
    }

    /// Letters on the path to `prefix` and the child count at each, for the X-ray.
    pub fn path(&self, prefix: &str) -> Vec<PathNode> {
        let mut out = vec![PathNode {
            node: 0,
            ch: None,
            children: self.nodes[0].children.len() as u32,
        }];
        let mut node = 0u32;
        for ch in prefix.chars() {
            let Some(next) = self.child(node, ch) else {
                break;
            };
            node = next;
            let n = &self.nodes[node as usize];
            out.push(PathNode {
                node,
                ch: Some(ch),
                children: n.children.len() as u32,
            });
        }
        out
    }
}

/// One book found under a prefix.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Hit {
    pub book: u32,
    pub weight: Weight,
    pub exact: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct PathNode {
    pub node: u32,
    pub ch: Option<char>,
    pub children: u32,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::trace::{Count, Trace};
    use proptest::prelude::*;
    use std::collections::{BTreeMap, BTreeSet};

    fn trie_of(pairs: &[(&str, u32)]) -> Trie {
        let mut t = Trie::new();
        for &(w, b) in pairs {
            t.insert(w, b, 1, &mut Count::default());
        }
        t
    }

    #[test]
    fn normalizes_accents_and_case() {
        assert_eq!(normalize("Hávamál"), "havamal");
        assert_eq!(
            words("The Saga of Grettir-the-Strong").collect::<Vec<_>>(),
            ["the", "saga", "of", "grettir", "the", "strong"]
        );
    }

    #[test]
    fn finds_books_under_a_prefix() {
        let t = trie_of(&[("iliad", 0), ("illiad", 9), ("ilium", 1), ("odyssey", 2)]);
        let mut books: Vec<u32> = t
            .collect("ili", &mut Count::default())
            .iter()
            .map(|h| h.book)
            .collect();
        books.sort();
        assert_eq!(books, [0, 1]);
        assert!(t.collect("x", &mut Count::default()).is_empty());
    }

    #[test]
    fn exact_word_is_marked() {
        let t = trie_of(&[("edda", 0), ("eddas", 1)]);
        let hits = t.collect("edda", &mut Count::default());
        assert!(hits.iter().any(|h| h.book == 0 && h.exact));
        assert!(hits.iter().any(|h| h.book == 1 && !h.exact));
    }

    #[test]
    fn completion_prefers_the_most_common_word() {
        let t = trie_of(&[("saga", 0), ("saga", 1), ("sagas", 2), ("sage", 3)]);
        assert_eq!(t.complete("sa", &mut Count::default()), Some("saga"));
        assert_eq!(t.complete("sage", &mut Count::default()), Some("sage"));
        assert_eq!(t.complete("q", &mut Count::default()), None);
    }

    #[test]
    fn trace_of_a_walk() {
        let t = trie_of(&[("ra", 0)]);
        let mut tr = Trace::new("trie", "find");
        t.find("rx", &mut tr);
        assert_eq!(tr.actions(), ["walk", "missing"]);
        let p = t.path("ra");
        assert_eq!(
            p.iter().map(|n| n.ch).collect::<Vec<_>>(),
            [None, Some('r'), Some('a')]
        );
    }

    proptest! {
        /// The trie returns exactly the books a linear scan with
        /// `starts_with` returns, for random words and prefixes.
        #[test]
        fn matches_linear_scan(
            entries in prop::collection::vec(("[a-d]{1,5}", 0u32..20), 0..60),
            prefixes in prop::collection::vec("[a-d]{0,3}", 1..10),
        ) {
            let mut t = Trie::new();
            for (w, b) in &entries {
                t.insert(w, *b, 1, &mut Count::default());
            }
            for p in &prefixes {
                let got: BTreeSet<u32> = t.collect(p, &mut Count::default()).iter().map(|h| h.book).collect();
                let want: BTreeSet<u32> = entries.iter().filter(|(w, _)| w.starts_with(p.as_str())).map(|(_, b)| *b).collect();
                prop_assert_eq!(got, want);
            }
        }

        /// The completion is a word with the highest book count under the
        /// prefix (ties: shortest, then smallest).
        #[test]
        fn completion_matches_brute_force(
            entries in prop::collection::vec(("[a-c]{1,4}", 0u32..8), 1..40),
            prefix in "[a-c]{0,2}",
        ) {
            let mut t = Trie::new();
            let mut counts: BTreeMap<String, BTreeSet<u32>> = BTreeMap::new();
            for (w, b) in &entries {
                t.insert(w, *b, 1, &mut Count::default());
                counts.entry(w.clone()).or_default().insert(*b);
            }
            let want = counts
                .iter()
                .filter(|(w, _)| w.starts_with(prefix.as_str()))
                .max_by(|(wa, a), (wb, b)| a.len().cmp(&b.len()).then((wb.len(), wb).cmp(&(wa.len(), wa))))
                .map(|(w, _)| w.clone());
            prop_assert_eq!(t.complete(&prefix, &mut Count::default()).map(str::to_string), want);
        }
    }
}
