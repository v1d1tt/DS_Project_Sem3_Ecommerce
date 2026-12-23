//! A trie over words and short phrases.
//!
//! It answers two questions the index cannot: which words start with these
//! letters (search as you type), and which words are almost this word (typing
//! mistakes). The second one walks the trie with one row of the edit-distance
//! table per letter, and leaves a branch as soon as no word below it can be
//! close enough. So a mistake costs a small part of the vocabulary, not all of it.
//!
//! Children are kept in a small sorted `Vec<(char, u32)>`: fan-out is low, so
//! a binary search over a few entries beats a hash map in time and memory.

#[derive(Debug, Clone, Default)]
struct Node {
    children: Vec<(char, u32)>,
    /// The id of the word that ends here.
    word: Option<u32>,
}

/// Words with an id each.
#[derive(Debug, Clone)]
pub struct Trie {
    nodes: Vec<Node>,
}

impl Default for Trie {
    fn default() -> Self {
        Self::new()
    }
}

/// What stays the same during one edit-distance walk.
struct Walk<'a> {
    word: &'a [char],
    max: usize,
    found: Vec<(u32, usize)>,
}

impl Trie {
    /// An empty trie.
    pub fn new() -> Self {
        Self {
            nodes: vec![Node::default()],
        }
    }

    fn child(&self, node: u32, ch: char) -> Option<u32> {
        let kids = &self.nodes[node as usize].children;
        kids.binary_search_by(|(c, _)| c.cmp(&ch))
            .ok()
            .map(|i| kids[i].1)
    }

    /// Store `word` with `id`. A word that is already there keeps its first id.
    pub fn insert(&mut self, word: &str, id: u32) {
        let mut node = 0u32;
        for ch in word.chars() {
            node = match self.child(node, ch) {
                Some(next) => next,
                None => {
                    let next = self.nodes.len() as u32;
                    self.nodes.push(Node::default());
                    let kids = &mut self.nodes[node as usize].children;
                    let at = kids.partition_point(|(c, _)| *c < ch);
                    kids.insert(at, (ch, next));
                    next
                }
            };
        }
        self.nodes[node as usize].word.get_or_insert(id);
    }

    fn find(&self, prefix: &str) -> Option<u32> {
        prefix.chars().try_fold(0, |node, ch| self.child(node, ch))
    }

    /// The id of exactly this word.
    pub fn get(&self, word: &str) -> Option<u32> {
        self.nodes[self.find(word)? as usize].word
    }

    /// The ids of all words that start with `prefix`, in alphabetical order.
    pub fn under(&self, prefix: &str) -> Vec<u32> {
        let mut ids = Vec::new();
        let mut stack: Vec<u32> = self.find(prefix).into_iter().collect();
        while let Some(n) = stack.pop() {
            let node = &self.nodes[n as usize];
            ids.extend(node.word);
            stack.extend(node.children.iter().rev().map(|&(_, c)| c));
        }
        ids
    }

    /// The ids of all words at most `max` typing mistakes away from `word`, with
    /// the number of mistakes. A mistake is one letter too many, one too few, one
    /// wrong, or two neighbours in the wrong order.
    pub fn near(&self, word: &str, max: usize) -> Vec<(u32, usize)> {
        let letters: Vec<char> = word.chars().collect();
        let first: Vec<usize> = (0..=letters.len()).collect();
        let mut walk = Walk {
            word: &letters,
            max,
            found: Vec::new(),
        };
        if let Some(id) = self.nodes[0].word.filter(|_| letters.len() <= max) {
            walk.found.push((id, letters.len()));
        }
        for &(ch, child) in &self.nodes[0].children {
            self.near_at(child, ch, None, &first, &mut walk);
        }
        walk.found
    }

    /// `row[i]` is the distance between the letters on the path so far and the
    /// first `i` letters of the word. `before` is the previous letter with the
    /// row in front of `row`; two swapped neighbours need both.
    fn near_at(
        &self,
        node: u32,
        ch: char,
        before: Option<(char, &[usize])>,
        row: &[usize],
        walk: &mut Walk,
    ) {
        let word = walk.word;
        let mut next = Vec::with_capacity(row.len());
        next.push(row[0] + 1);
        for i in 1..row.len() {
            let same = usize::from(word[i - 1] != ch);
            let mut best = (row[i - 1] + same).min(row[i] + 1).min(next[i - 1] + 1);
            if let Some((prev, older)) = before
                && i > 1
                && word[i - 1] == prev
                && word[i - 2] == ch
            {
                best = best.min(older[i - 2] + 1);
            }
            next.push(best);
        }
        let here = &self.nodes[node as usize];
        if let Some(id) = here.word
            && next[word.len()] <= walk.max
        {
            walk.found.push((id, next[word.len()]));
        }
        if next.iter().any(|&d| d <= walk.max) {
            for &(c, child) in &here.children {
                self.near_at(child, c, Some((ch, row)), &next, walk);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    use std::collections::BTreeSet;

    fn trie_of(words: &[&str]) -> Trie {
        let mut t = Trie::new();
        for (i, w) in words.iter().enumerate() {
            t.insert(w, i as u32);
        }
        t
    }

    #[test]
    fn finds_words_and_prefixes() {
        let t = trie_of(&["lamp", "lampshade", "ladder", "rug"]);
        assert_eq!(t.get("lamp"), Some(0));
        assert_eq!(t.get("lam"), None);
        assert_eq!(t.under("la"), [2, 0, 1]);
        assert!(t.under("x").is_empty());
    }

    #[test]
    fn finds_words_with_typing_mistakes() {
        let t = trie_of(&["chair", "chain", "sofa", "headphones"]);
        assert_eq!(t.near("chiar", 1), [(0, 1)]);
        assert_eq!(t.near("dofa", 1), [(2, 1)]);
        assert_eq!(t.near("hedphnes", 2), [(3, 2)]);
        assert!(t.near("table", 1).is_empty());
    }

    /// The whole table, the way a textbook writes it.
    fn distance(a: &str, b: &str) -> usize {
        let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
        let mut d = vec![vec![0; b.len() + 1]; a.len() + 1];
        for i in 0..=a.len() {
            for j in 0..=b.len() {
                d[i][j] = if i == 0 || j == 0 {
                    i + j
                } else {
                    let mut best = (d[i - 1][j] + 1)
                        .min(d[i][j - 1] + 1)
                        .min(d[i - 1][j - 1] + usize::from(a[i - 1] != b[j - 1]));
                    if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                        best = best.min(d[i - 2][j - 2] + 1);
                    }
                    best
                };
            }
        }
        d[a.len()][b.len()]
    }

    proptest! {
        #[test]
        fn matches_a_scan_of_all_words(
            words in prop::collection::btree_set("[a-c]{0,6}", 0..40),
            query in "[a-c]{0,6}",
            max in 0usize..4,
        ) {
            let words: Vec<String> = words.into_iter().collect();
            let t = trie_of(&words.iter().map(String::as_str).collect::<Vec<_>>());
            let ids = |keep: &dyn Fn(&str) -> bool| -> Vec<u32> {
                (0..words.len()).filter(|&i| keep(&words[i])).map(|i| i as u32).collect()
            };
            prop_assert_eq!(t.under(&query), ids(&|w| w.starts_with(&query)));
            prop_assert_eq!(t.get(&query).into_iter().collect::<Vec<_>>(), ids(&|w| w == query));
            let got: BTreeSet<(u32, usize)> = t.near(&query, max).into_iter().collect();
            let want: BTreeSet<(u32, usize)> = (0..words.len())
                .map(|i| (i as u32, distance(&words[i], &query)))
                .filter(|&(_, d)| d <= max)
                .collect();
            prop_assert_eq!(got, want);
        }
    }
}
