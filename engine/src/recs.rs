//! Readers also bought and bestsellers, built from every placed order.
//!
//! [`Sales`] keeps a [`CoGraph`] (books that share an order) and the copies
//! sold per book. The graph's nodes are title ranks, not catalog indices, so
//! its tie break (lower node first) is "by title". Answers are given as
//! catalog indices.
//!
//! Both answers also run the naive way, counted with [`Count`]: counting pairs
//! over every basket, and sorting every sold book.

use serde::Serialize;

use crate::catalog::Catalog;
use crate::graph::CoGraph;
use crate::orders::OrderLine;
use crate::topk::top_k;
use crate::trace::{Count, Step, Trace, Tracer};

/// Books shown under "Readers also bought".
pub const ALSO_BOUGHT: usize = 4;
/// Neighbours the X-ray draws (the first `ALSO_BOUGHT` are the chosen ones).
pub const DRAWN: usize = 8;
/// Most bestsellers one call returns.
pub const MAX_BESTSELLERS: u32 = 10;

/// A book and a number: how often it was bought with another book, or how
/// many copies were sold.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Counted {
    pub book: u32,
    pub count: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct AlsoBought {
    pub book: u32,
    /// Up to `ALSO_BOUGHT` books, most often bought together first (ties by title).
    pub items: Vec<Counted>,
    /// Up to `DRAWN` neighbours in the same order, for the X-ray.
    pub drawn: Vec<Counted>,
    /// Every book that shares an order with this one.
    pub neighbours: usize,
    /// Orders placed so far.
    pub orders: usize,
    pub trace: Trace,
    /// Steps counting pairs over every basket would need.
    pub naive_steps: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Bestsellers {
    pub k: u32,
    /// Most copies sold first (ties by title); only books that sold.
    pub items: Vec<Counted>,
    /// Books with at least one copy sold.
    pub sold_books: usize,
    pub orders: usize,
    pub trace: Trace,
    /// Steps a full sort of every sold book would need.
    pub naive_steps: u64,
}

/// What every placed order added up to.
#[derive(Debug, Clone)]
pub struct Sales {
    /// Catalog index at each title rank.
    by_rank: Vec<u32>,
    /// Title rank of each catalog index.
    rank: Vec<u32>,
    graph: CoGraph,
    /// Copies sold, by catalog index.
    copies: Vec<u32>,
    /// Every basket as catalog indices, oldest first (the naive way scans these).
    baskets: Vec<Vec<u32>>,
}

impl Sales {
    pub fn new(catalog: &Catalog) -> Self {
        let n = catalog.len();
        let mut by_rank: Vec<u32> = (0..n as u32).collect();
        by_rank.sort_by(|&a, &b| {
            let title = |i: u32| catalog.get(i).map(|x| x.title.as_str());
            title(a).cmp(&title(b)).then(a.cmp(&b))
        });
        let mut rank = vec![0; n];
        for (r, &book) in by_rank.iter().enumerate() {
            rank[book as usize] = r as u32;
        }
        Self {
            by_rank,
            rank,
            graph: CoGraph::new(n),
            copies: vec![0; n],
            baskets: Vec::new(),
        }
    }

    /// Orders added so far.
    pub fn order_count(&self) -> usize {
        self.baskets.len()
    }

    /// Add one placed order. Lines with an unknown book are ignored.
    pub fn add_order(&mut self, lines: &[OrderLine]) {
        let known: Vec<&OrderLine> = lines
            .iter()
            .filter(|l| (l.book as usize) < self.rank.len())
            .collect();
        let ranks: Vec<u32> = known.iter().map(|l| self.rank[l.book as usize]).collect();
        self.graph.add_basket(&ranks, &mut Count::default());
        for l in &known {
            let c = &mut self.copies[l.book as usize];
            *c = c.saturating_add(l.qty);
        }
        self.baskets.push(known.iter().map(|l| l.book).collect());
    }

    /// Copies sold of one book; 0 for an unknown book.
    pub fn copies(&self, book: u32) -> u32 {
        self.copies.get(book as usize).copied().unwrap_or(0)
    }

    /// Times two books were in the same order.
    pub fn together(&self, a: u32, b: u32) -> u32 {
        match (self.rank.get(a as usize), self.rank.get(b as usize)) {
            (Some(&ra), Some(&rb)) => self.graph.weight(ra, rb),
            _ => 0,
        }
    }

    /// Books bought with `book`, with the steps the graph took and the steps
    /// the naive pair count took. An unknown book is an error.
    pub fn also_bought(&self, catalog: &Catalog, book: u32) -> Result<AlsoBought, String> {
        let Some(&node) = self.rank.get(book as usize) else {
            return Err(format!("no book with number {book}"));
        };
        let mut named = self.named("graph", "also bought", Some(node), catalog);
        let picked = self.graph.neighbours(node, ALSO_BOUGHT, &mut named);
        let drawn = self.graph.neighbours(node, DRAWN, &mut Count::default());
        let mut naive = Count::default();
        self.naive_also_bought(book, ALSO_BOUGHT, &mut naive);
        let to_book = |&(n, w): &(u32, u32)| Counted {
            book: self.by_rank[n as usize],
            count: w,
        };
        Ok(AlsoBought {
            book,
            items: picked.iter().map(to_book).collect(),
            drawn: drawn.iter().map(to_book).collect(),
            neighbours: self.graph.degree(node),
            orders: self.baskets.len(),
            trace: named.trace,
            naive_steps: naive.0,
        })
    }

    /// The reference: count every pair over every basket, then sort. Steps:
    /// "scan" per entry looked at while searching a basket, "tally" per pair
    /// counted, "compare" per comparison of the final sort.
    pub fn naive_also_bought(&self, book: u32, k: usize, count: &mut Count) -> Vec<Counted> {
        let mut tally = vec![0u32; self.copies.len()];
        for basket in &self.baskets {
            let mut found = false;
            for &b in basket {
                count.step(b, "scan", String::new);
                found |= b == book;
            }
            if found {
                for &b in basket.iter().filter(|&&b| b != book) {
                    count.step(b, "tally", String::new);
                    tally[b as usize] += 1;
                }
            }
        }
        let mut found: Vec<Counted> = tally
            .iter()
            .enumerate()
            .filter(|&(_, &c)| c > 0)
            .map(|(b, &count)| Counted {
                book: b as u32,
                count,
            })
            .collect();
        found.sort_by(|a, b| {
            count.step(a.book, "compare", String::new);
            b.count
                .cmp(&a.count)
                .then(self.rank[a.book as usize].cmp(&self.rank[b.book as usize]))
        });
        found.truncate(k);
        found
    }

    /// The `k` best sellers (`k` is clamped to 1..=10) through a size-k heap.
    pub fn bestsellers(&self, catalog: &Catalog, k: u32) -> Bestsellers {
        let k = k.clamp(1, MAX_BESTSELLERS);
        let sold = self.sold();
        let mut named = self.named("topk", "bestsellers", None, catalog);
        let best = top_k(sold.iter().copied(), k as usize, &mut named);
        let mut naive = Count::default();
        self.naive_bestsellers(k as usize, &mut naive);
        Bestsellers {
            k,
            items: best
                .iter()
                .map(|&(copies, r)| Counted {
                    book: self.by_rank[r as usize],
                    count: copies,
                })
                .collect(),
            sold_books: sold.len(),
            orders: self.baskets.len(),
            trace: named.trace,
            naive_steps: naive.0,
        }
    }

    /// The reference: sort every sold book by copies (counting each
    /// comparison) and keep the first `k`.
    pub fn naive_bestsellers(&self, k: usize, count: &mut Count) -> Vec<Counted> {
        let mut sold = self.sold();
        sold.sort_by(|a, b| {
            count.step(a.1, "compare", String::new);
            b.0.cmp(&a.0).then(a.1.cmp(&b.1))
        });
        sold.truncate(k);
        sold.iter()
            .map(|&(copies, r)| Counted {
                book: self.by_rank[r as usize],
                count: copies,
            })
            .collect()
    }

    /// `(copies, title rank)` of every book that sold.
    fn sold(&self) -> Vec<(u32, u32)> {
        (0..self.rank.len() as u32)
            .map(|r| (self.copies[self.by_rank[r as usize] as usize], r))
            .filter(|&(copies, _)| copies > 0)
            .collect()
    }

    fn named<'a>(
        &'a self,
        structure: &'static str,
        operation: &'static str,
        center: Option<u32>,
        catalog: &'a Catalog,
    ) -> Named<'a> {
        Named {
            trace: Trace::new(structure, operation),
            sales: self,
            catalog,
            center,
        }
    }
}

/// A tracer that gets title ranks from the structures and records catalog
/// indices and titles, which is what the X-ray shows.
struct Named<'a> {
    trace: Trace,
    sales: &'a Sales,
    catalog: &'a Catalog,
    center: Option<u32>,
}

impl Tracer for Named<'_> {
    fn step(&mut self, node: u32, action: &'static str, _label: impl FnOnce() -> String) {
        let book = self
            .sales
            .by_rank
            .get(node as usize)
            .copied()
            .unwrap_or(node);
        let title = self
            .catalog
            .get(book)
            .map_or_else(|| format!("book {book}"), |b| b.title.clone());
        let label = match (action, self.center) {
            ("scan" | "pick", Some(c)) => {
                format!("{title}, together {}", self.sales.graph.weight(c, node))
            }
            ("offer" | "keep" | "replace" | "skip", _) => {
                format!("{title}, {} sold", self.sales.copies(book))
            }
            _ => title,
        };
        self.trace.steps.push(Step {
            node: book,
            action,
            label,
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::CATALOG_JSON;
    use proptest::prelude::*;
    use std::collections::HashMap;

    fn catalog() -> Catalog {
        Catalog::from_json(CATALOG_JSON).unwrap()
    }

    fn lines(books: &[(u32, u32)]) -> Vec<OrderLine> {
        books
            .iter()
            .map(|&(book, qty)| OrderLine { book, qty })
            .collect()
    }

    fn title(c: &Catalog, i: u32) -> String {
        c.get(i).unwrap().title.clone()
    }

    #[test]
    fn also_bought_counts_orders_and_breaks_ties_by_title() {
        let c = catalog();
        let mut s = Sales::new(&c);
        // Pick three books and find the one with the latest title.
        let mut ids = [0u32, 1, 2, 3];
        ids.sort_by_key(|&i| title(&c, i));
        let [first, second, third, fourth] = ids;
        s.add_order(&lines(&[(fourth, 1), (first, 1)]));
        s.add_order(&lines(&[(fourth, 2), (second, 1)]));
        s.add_order(&lines(&[(fourth, 1), (second, 1), (third, 1)]));
        let r = s.also_bought(&c, fourth).unwrap();
        let got: Vec<(u32, u32)> = r.items.iter().map(|x| (x.book, x.count)).collect();
        // `second` was bought with it twice; `first` and `third` once each, by title.
        assert_eq!(got, [(second, 2), (first, 1), (third, 1)]);
        assert_eq!((r.neighbours, r.orders), (3, 3));
        assert_eq!(r.trace.actions()[0], "visit");
        assert_eq!(r.trace.steps[0].label, title(&c, fourth));
        assert_eq!(s.copies(fourth), 4);
        assert_eq!(s.together(fourth, second), 2);
    }

    #[test]
    fn also_bought_is_empty_for_a_book_nobody_paired() {
        let c = catalog();
        let mut s = Sales::new(&c);
        assert!(s.also_bought(&c, 5).unwrap().items.is_empty());
        s.add_order(&lines(&[(5, 3)]));
        let r = s.also_bought(&c, 5).unwrap();
        assert!(r.items.is_empty() && r.drawn.is_empty());
        assert_eq!(r.neighbours, 0);
    }

    #[test]
    fn unknown_books_are_errors_not_panics() {
        let c = catalog();
        let mut s = Sales::new(&c);
        let n = c.len() as u32;
        assert!(s.also_bought(&c, n).is_err());
        assert!(s.also_bought(&c, u32::MAX).is_err());
        // Bad lines in an order are ignored.
        s.add_order(&lines(&[(0, 1), (n, 1), (u32::MAX, 1)]));
        assert_eq!((s.copies(0), s.copies(n), s.order_count()), (1, 0, 1));
        assert_eq!(s.together(0, n), 0);
    }

    #[test]
    fn drawn_shows_more_than_chosen_in_the_same_order() {
        let c = catalog();
        let mut s = Sales::new(&c);
        for other in 1..=6u32 {
            s.add_order(&lines(&[(0, 1), (other, 1)]));
        }
        let r = s.also_bought(&c, 0).unwrap();
        assert_eq!((r.items.len(), r.drawn.len(), r.neighbours), (4, 6, 6));
        assert_eq!(r.items[..], r.drawn[..4]);
    }

    #[test]
    fn bestsellers_rank_copies_then_title_and_clamp_k() {
        let c = catalog();
        let mut s = Sales::new(&c);
        assert!(s.bestsellers(&c, 5).items.is_empty());
        s.add_order(&lines(&[(10, 2), (11, 1)]));
        s.add_order(&lines(&[(12, 3), (11, 1)]));
        let r = s.bestsellers(&c, 2);
        assert_eq!(r.items.len(), 2);
        assert_eq!((r.items[0].book, r.items[0].count), (12, 3));
        assert_eq!(r.items[1].count, 2);
        let all = s.bestsellers(&c, 99);
        assert_eq!((all.k, all.items.len(), all.sold_books), (10, 3, 3));
        let low = s.bestsellers(&c, 0);
        assert_eq!((low.k, low.items.len()), (1, 1));
        // 11 sold 2 copies in total, the same as 10: the title decides.
        let want_first = if title(&c, 10) < title(&c, 11) {
            10
        } else {
            11
        };
        assert_eq!(all.items[1].book, want_first);
        assert_eq!(all.trace.steps[0].action, "offer");
        assert!(all.trace.steps[0].label.contains("sold"));
    }

    #[test]
    fn the_graph_beats_counting_pairs_once_there_are_many_orders() {
        let c = catalog();
        let mut s = Sales::new(&c);
        for i in 0..100u32 {
            s.add_order(&lines(&[(i % 7, 1), ((i + 1) % 7, 1), (50 + i % 20, 1)]));
        }
        let r = s.also_bought(&c, 0).unwrap();
        assert!(r.naive_steps > r.trace.len() as u64);
        let b = s.bestsellers(&c, 5);
        assert!(b.naive_steps > 0 && b.trace.len() == b.sold_books * 2);
    }

    proptest! {
        /// Graph answers equal brute-force pair counting over the raw baskets,
        /// and bestsellers equal a full sort of the copies sold.
        #[test]
        fn matches_brute_force_and_full_sort(
            orders in prop::collection::vec(
                prop::collection::vec((0u32..12, 1u32..4), 1..5),
                0..40,
            ),
            k in 0u32..14,
        ) {
            let c = catalog();
            let mut s = Sales::new(&c);
            let mut pairs: HashMap<(u32, u32), u32> = HashMap::new();
            let mut sold: HashMap<u32, u32> = HashMap::new();
            for order in &orders {
                // An order holds each book once, as the engine builds them.
                let mut seen = Vec::new();
                let mut l = Vec::new();
                for &(b, q) in order {
                    if !seen.contains(&b) { seen.push(b); l.push((b, q)); }
                }
                s.add_order(&lines(&l));
                for (i, &(a, qa)) in l.iter().enumerate() {
                    *sold.entry(a).or_default() += qa;
                    for &(b, _) in &l[i + 1..] {
                        *pairs.entry((a.min(b), a.max(b))).or_default() += 1;
                    }
                }
            }
            let by_title = |a: u32, b: u32| (title(&c, a), a).cmp(&(title(&c, b), b));
            for book in 0..12u32 {
                let mut want: Vec<(u32, u32)> = pairs.iter()
                    .filter_map(|(&(x, y), &w)| match (x == book, y == book) {
                        (true, _) => Some((y, w)),
                        (_, true) => Some((x, w)),
                        _ => None,
                    })
                    .collect();
                want.sort_by(|p, q| q.1.cmp(&p.1).then(by_title(p.0, q.0)));
                let r = s.also_bought(&c, book).unwrap();
                let got: Vec<(u32, u32)> = r.drawn.iter().map(|x| (x.book, x.count)).collect();
                prop_assert_eq!(&got[..], &want[..want.len().min(DRAWN)]);
                prop_assert_eq!(r.items.len(), want.len().min(ALSO_BOUGHT));
                prop_assert_eq!(r.neighbours, want.len());
                let naive = s.naive_also_bought(book, ALSO_BOUGHT, &mut Count::default());
                prop_assert_eq!(naive, r.items);
            }
            let mut want: Vec<(u32, u32)> = sold.iter().map(|(&b, &n)| (b, n)).collect();
            want.sort_by(|p, q| q.1.cmp(&p.1).then(by_title(p.0, q.0)));
            let kk = k.clamp(1, MAX_BESTSELLERS) as usize;
            want.truncate(kk);
            let r = s.bestsellers(&c, k);
            let got: Vec<(u32, u32)> = r.items.iter().map(|x| (x.book, x.count)).collect();
            prop_assert_eq!(got, want);
            prop_assert_eq!(r.sold_books, sold.len());
        }
    }
}
