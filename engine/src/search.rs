//! Search as you type: the query is split into words, each word is a prefix
//! looked up in the trie, and a book must match every word.
//!
//! The same query also runs as a naive linear scan (every word of every book
//! checked with `starts_with`), so the X-ray can show both step counts.

use crate::catalog::Catalog;
use crate::trace::{Count, Trace, Tracer};
use crate::trie::{self, Hit, PathNode, Trie, Weight};
use serde::Serialize;

/// Longest query the engine accepts, in characters. Longer input is cut.
pub const MAX_QUERY_CHARS: usize = 64;
/// Most words used from one query.
pub const MAX_TERMS: usize = 6;

const STOP_WORDS: [&str; 9] = ["the", "of", "and", "a", "an", "in", "to", "on", "or"];

/// The text fields of a book and how much a match in each counts.
fn fields(book: &crate::catalog::Book) -> [(&str, Weight); 6] {
    [
        (book.title.as_str(), 3),
        (book.author.as_str(), 2),
        (book.translator.as_deref().unwrap_or(""), 2),
        (book.culture.as_str(), 1),
        (book.kind.as_str(), 1),
        (book.era.as_str(), 1),
    ]
}

fn book_words(book: &crate::catalog::Book) -> impl Iterator<Item = (String, Weight)> + '_ {
    fields(book)
        .into_iter()
        .flat_map(|(text, w)| trie::words(text).map(move |word| (word, w)))
        .chain(
            book.tags
                .iter()
                .flat_map(|t| trie::words(t).map(|w| (w, 1))),
        )
        .filter(|(w, _)| !STOP_WORDS.contains(&w.as_str()))
}

/// Build the search trie over the catalog.
pub fn build(catalog: &Catalog) -> Trie {
    let mut t = Trie::new();
    let mut count = Count::default();
    for book in catalog.books() {
        for (word, weight) in book_words(book) {
            t.insert(&word, book.index, weight, &mut count);
        }
    }
    t
}

/// Split a query into normalized terms, dropping stop words but keeping the
/// last word even if it is one (the reader may still be typing "theo...").
pub fn terms(query: &str) -> Vec<String> {
    let cut: String = query.chars().take(MAX_QUERY_CHARS).collect();
    let all: Vec<String> = trie::words(&cut).collect();
    let last = all.len().saturating_sub(1);
    all.into_iter()
        .enumerate()
        .filter(|(i, w)| *i == last || !STOP_WORDS.contains(&w.as_str()))
        .map(|(_, w)| w)
        .take(MAX_TERMS)
        .collect()
}

#[derive(Debug, Clone, Serialize)]
pub struct SearchResult {
    pub query: String,
    pub terms: Vec<String>,
    /// Matching book indices, best first.
    pub books: Vec<u32>,
    /// Inline completion of the last term, if the trie has one.
    pub completion: Option<String>,
    /// Path to the last term, for the X-ray diagram.
    pub path: Vec<PathNode>,
    pub trace: Trace,
    /// Steps the naive scan needed for the same answer.
    pub naive_steps: u64,
    pub trie_nodes: usize,
    pub trie_words: usize,
}

pub fn search(trie: &Trie, catalog: &Catalog, query: &str) -> SearchResult {
    let terms = terms(query);
    let mut trace = Trace::new("trie", "search");
    let mut books: Vec<u32>;
    if terms.is_empty() {
        books = (0..catalog.len() as u32).collect();
        books.sort_by(|a, b| {
            catalog
                .get(*a)
                .map(|x| &x.title)
                .cmp(&catalog.get(*b).map(|x| &x.title))
        });
    } else {
        // score[book] = sum over terms of (weight, +1 if the word is exact).
        let mut scored: Option<Vec<(u32, u32)>> = None;
        for term in &terms {
            let hits: Vec<Hit> = trie.collect(term, &mut trace);
            let next: Vec<(u32, u32)> = hits
                .iter()
                .map(|h| (h.book, u32::from(h.weight) * 2 + u32::from(h.exact)))
                .collect();
            scored = Some(match scored {
                None => next,
                Some(prev) => prev
                    .into_iter()
                    .filter_map(|(b, s)| {
                        next.iter()
                            .find(|(nb, _)| *nb == b)
                            .map(|(_, ns)| (b, s + ns))
                    })
                    .collect(),
            });
        }
        let mut scored = scored.unwrap_or_default();
        scored.sort_by(|(a, sa), (b, sb)| {
            sb.cmp(sa).then_with(|| {
                catalog
                    .get(*a)
                    .map(|x| &x.title)
                    .cmp(&catalog.get(*b).map(|x| &x.title))
            })
        });
        books = scored.into_iter().map(|(b, _)| b).collect();
    }
    let last = terms.last().cloned().unwrap_or_default();
    let completion = if last.is_empty() {
        None
    } else {
        trie.complete(&last, &mut trace)
            .filter(|w| *w != last)
            .map(str::to_string)
    };
    SearchResult {
        query: query.chars().take(MAX_QUERY_CHARS).collect(),
        path: trie.path(&last),
        naive_steps: naive(catalog, &terms, &mut Count::default()).1,
        terms,
        books,
        completion,
        trace,
        trie_nodes: trie.node_count(),
        trie_words: trie.word_count(),
    }
}

/// The reference: check every word of every book against every term.
/// Returns the matching books (unsorted) and the comparison count.
pub fn naive(catalog: &Catalog, terms: &[String], count: &mut Count) -> (Vec<u32>, u64) {
    let mut out = Vec::new();
    for book in catalog.books() {
        let words: Vec<String> = book_words(book).map(|(w, _)| w).collect();
        let all = terms.iter().all(|t| {
            words.iter().any(|w| {
                count.step(book.index, "compare", String::new);
                w.starts_with(t.as_str())
            })
        });
        if all {
            out.push(book.index);
        }
    }
    (out, count.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::CATALOG_JSON;
    use proptest::prelude::*;

    fn real() -> (Catalog, Trie) {
        let c = Catalog::from_json(CATALOG_JSON).unwrap();
        let t = build(&c);
        (c, t)
    }

    #[test]
    fn finds_the_iliad_by_title_prefix_and_ranks_title_matches_first() {
        let (c, t) = real();
        let r = search(&t, &c, "ilia");
        let first = c.get(r.books[0]).unwrap();
        assert!(
            first.title.to_lowercase().contains("iliad"),
            "{}",
            first.title
        );
        assert_eq!(r.completion.as_deref(), Some("iliad"));
    }

    #[test]
    fn several_words_narrow_the_result() {
        let (c, t) = real();
        let one = search(&t, &c, "saga").books.len();
        let two = search(&t, &c, "saga norse").books.len();
        assert!(two <= one && two > 0);
    }

    #[test]
    fn empty_query_lists_every_book_by_title() {
        let (c, t) = real();
        let r = search(&t, &c, "  ");
        assert_eq!(r.books.len(), c.len());
        assert!(r.trace.is_empty());
    }

    #[test]
    fn long_queries_are_cut_and_hostile_text_is_just_text() {
        let (c, t) = real();
        let r = search(&t, &c, &"<script>alert(1)</script>".repeat(20));
        assert_eq!(r.query.chars().count(), MAX_QUERY_CHARS);
        assert!(r.terms.len() <= MAX_TERMS);
        assert!(r.books.is_empty());
    }

    #[test]
    fn the_trie_does_less_work_than_the_scan() {
        let (c, t) = real();
        let r = search(&t, &c, "odyss");
        assert!(
            (r.trace.len() as u64) < r.naive_steps,
            "{} vs {}",
            r.trace.len(),
            r.naive_steps
        );
    }

    proptest! {
        /// On the real catalog, trie search returns the same set of books as
        /// the naive scan for random queries.
        #[test]
        fn same_books_as_the_naive_scan(q in "[a-z ]{0,12}") {
            let (c, t) = real();
            let r = search(&t, &c, &q);
            let mut got = r.books.clone();
            got.sort_unstable();
            let mut want = if r.terms.is_empty() { (0..c.len() as u32).collect() } else { naive(&c, &r.terms, &mut Count::default()).0 };
            want.sort_unstable();
            prop_assert_eq!(got, want);
        }
    }
}
