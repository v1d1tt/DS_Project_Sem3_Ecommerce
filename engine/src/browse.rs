//! Browse the shelf: search, then sort by price and cut to a price range.
//!
//! The price part runs on the AVL order-statistic tree (`avl.rs`), keyed by
//! `(price_cents, book_index)`. A range query walks only the subtrees that can
//! hold prices in range, so it costs O(log n + k) for k results, and `rank`
//! says where the range sits in the whole shop. The same answer is also
//! computed by a naive filter and full sort, so the X-ray can compare them.

use crate::avl::{Key, NodeView, OrderTree};
use crate::catalog::Catalog;
use crate::search::{self, SearchResult};
use crate::trace::{Count, Trace, Tracer};
use crate::trie::{PathNode, Trie};
use serde::Serialize;
use std::collections::{HashMap, HashSet};

/// Nodes at this depth or deeper are left out of the X-ray tree unless the
/// operation touched them (the root has depth 0).
pub const SHOW_DEPTH: u32 = 6;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Sort {
    /// The trie's order: best match first.
    Relevance,
    /// Title A to Z.
    Title,
    PriceAsc,
    PriceDesc,
}

impl Sort {
    /// Read the name the page sends. Anything else is an error, not a guess.
    pub fn parse(name: &str) -> Result<Self, String> {
        match name {
            "relevance" => Ok(Self::Relevance),
            "title" => Ok(Self::Title),
            "price_asc" => Ok(Self::PriceAsc),
            "price_desc" => Ok(Self::PriceDesc),
            other => Err(format!(
                "unknown sort {:?}",
                other.chars().take(20).collect::<String>()
            )),
        }
    }

    fn by_price(self) -> bool {
        matches!(self, Self::PriceAsc | Self::PriceDesc)
    }
}

/// One node of the pruned tree the X-ray draws.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PrunedNode {
    /// Arena index; the same id the trace steps carry.
    pub id: u32,
    pub price_cents: u32,
    pub book: u32,
    /// Children that are part of the pruned tree.
    pub left: Option<u32>,
    pub right: Option<u32>,
    pub depth: u32,
    /// Keys below this node that were cut from the picture.
    pub hidden: u32,
    /// Position of the first step that touched this node, counting each
    /// touched node once; `None` when the operation never reached it.
    pub touch: Option<u32>,
    /// True when the node's key was part of the answer.
    pub found: bool,
}

/// The tree with the deep, untouched nodes cut away.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PrunedTree {
    pub root: Option<u32>,
    /// Parents before children.
    pub nodes: Vec<PrunedNode>,
    /// Keys in the whole tree.
    pub total: usize,
    pub height: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct BrowseResult {
    pub query: String,
    pub terms: Vec<String>,
    pub sort: Sort,
    /// Matching book indices in the order to show.
    pub books: Vec<u32>,
    pub completion: Option<String>,
    /// Path to the last term, for the trie diagram.
    pub path: Vec<PathNode>,
    pub trie_nodes: usize,
    pub trie_words: usize,
    pub trie_trace: Trace,
    /// Steps the naive word scan needed.
    pub trie_naive_steps: u64,
    /// True when the price tree ran (a price sort or a narrowed range).
    pub price_active: bool,
    pub tree_trace: Trace,
    /// Steps a filter plus full sort needed; 0 when the price tree did not run.
    pub naive_steps: u64,
    /// The price range used, in cents, after swapping and clamping.
    pub min_cents: u32,
    pub max_cents: u32,
    /// Lowest and highest price in the whole shop.
    pub shop_min_cents: u32,
    pub shop_max_cents: u32,
    /// Position (from 1, cheapest first) of the first book in range.
    pub cheapest_rank: usize,
    /// Position of the last book in range: books in the shop priced at or below the top.
    pub dearest_rank: usize,
    /// Books in the whole shop inside the range, whatever the query.
    pub in_range: usize,
    pub tree: PrunedTree,
}

/// The order tree over every book: key `(price_cents, book_index)`.
pub fn build_tree(catalog: &Catalog) -> OrderTree {
    let mut tree = OrderTree::new();
    let mut count = Count::default();
    for b in catalog.books() {
        tree.insert((b.price_cents, b.index), &mut count);
    }
    tree
}

/// Swap a reversed range, then clamp both ends to the shop's prices.
pub fn clamp_range(min: i64, max: i64, shop_min: u32, shop_max: u32) -> (u32, u32) {
    let (a, b) = if min > max { (max, min) } else { (min, max) };
    let fit = |v: i64| v.clamp(i64::from(shop_min), i64::from(shop_max)) as u32;
    (fit(a), fit(b))
}

/// Lowest and highest price in the shop; `(0, 0)` for an empty shop.
fn shop_range(tree: &OrderTree) -> (u32, u32) {
    let mut count = Count::default();
    match (
        tree.select(0, &mut count),
        tree.len()
            .checked_sub(1)
            .and_then(|last| tree.select(last, &mut count)),
    ) {
        (Some(lo), Some(hi)) => (lo.0, hi.0),
        _ => (0, 0),
    }
}

fn title_key(catalog: &Catalog, book: u32) -> (String, u32) {
    let title = catalog.get(book).map(|b| b.title.to_lowercase());
    (title.unwrap_or_default(), book)
}

fn sort_by_title(catalog: &Catalog, books: &mut Vec<u32>) {
    let mut keyed: Vec<(String, u32)> = books.iter().map(|b| title_key(catalog, *b)).collect();
    keyed.sort_unstable();
    *books = keyed.into_iter().map(|(_, b)| b).collect();
}

pub fn browse(
    trie: &Trie,
    tree: &OrderTree,
    catalog: &Catalog,
    query: &str,
    min_cents: i64,
    max_cents: i64,
    sort: Sort,
) -> BrowseResult {
    let found: SearchResult = search::search(trie, catalog, query);
    let (shop_min, shop_max) = shop_range(tree);
    let (lo, hi) = clamp_range(min_cents, max_cents, shop_min, shop_max);
    let narrowed = lo > shop_min || hi < shop_max;
    let price_active = narrowed || sort.by_price();

    let mut tree_trace = Trace::new("avl", "range");
    let mut books;
    let (mut cheapest_rank, mut dearest_rank) = (1, tree.len());
    let mut naive_steps = 0;

    if price_active {
        let keys = tree.range((lo, 0), (hi, u32::MAX), &mut tree_trace);
        cheapest_rank = tree.rank((lo, 0), &mut tree_trace) + 1;
        dearest_rank = tree.rank((hi, u32::MAX), &mut tree_trace);
        let mut seen = vec![false; catalog.len()];
        if sort.by_price() {
            for b in &found.books {
                seen[*b as usize] = true;
            }
            let pick = |k: &Key| seen[k.1 as usize].then_some(k.1);
            books = if sort == Sort::PriceAsc {
                keys.iter().filter_map(pick).collect()
            } else {
                keys.iter().rev().filter_map(pick).collect()
            };
        } else {
            for k in &keys {
                seen[k.1 as usize] = true;
            }
            books = found
                .books
                .iter()
                .copied()
                .filter(|b| seen[*b as usize])
                .collect();
            if sort == Sort::Title {
                sort_by_title(catalog, &mut books);
            }
        }
        naive_steps = naive(
            catalog,
            &found.books,
            (lo, hi),
            narrowed,
            sort,
            &mut Count::default(),
        )
        .1;
    } else {
        books = found.books.clone();
        if sort == Sort::Title {
            sort_by_title(catalog, &mut books);
        }
    }

    let tree_view = if price_active {
        prune(tree, &tree_trace)
    } else {
        PrunedTree {
            root: None,
            nodes: Vec::new(),
            total: tree.len(),
            height: tree.height(),
        }
    };
    BrowseResult {
        query: found.query,
        terms: found.terms,
        sort,
        books,
        completion: found.completion,
        path: found.path,
        trie_nodes: found.trie_nodes,
        trie_words: found.trie_words,
        trie_trace: found.trace,
        trie_naive_steps: found.naive_steps,
        price_active,
        tree_trace,
        naive_steps,
        min_cents: lo,
        max_cents: hi,
        shop_min_cents: shop_min,
        shop_max_cents: shop_max,
        cheapest_rank,
        dearest_rank,
        in_range: (dearest_rank + 1).saturating_sub(cheapest_rank),
        tree: tree_view,
    }
}

/// The reference: check the price of every searched book, then sort the
/// survivors with a counted comparison. Returns the books in order and the
/// number of steps. The range check is skipped when the range is the whole shop.
pub fn naive(
    catalog: &Catalog,
    searched: &[u32],
    range: (u32, u32),
    narrowed: bool,
    sort: Sort,
    count: &mut Count,
) -> (Vec<u32>, u64) {
    let price = |b: u32| catalog.get(b).map_or(0, |x| x.price_cents);
    let mut books: Vec<u32> = if narrowed {
        searched
            .iter()
            .copied()
            .filter(|b| {
                count.step(*b, "compare", String::new);
                (range.0..=range.1).contains(&price(*b))
            })
            .collect()
    } else {
        searched.to_vec()
    };
    if sort.by_price() {
        let desc = sort == Sort::PriceDesc;
        books.sort_by(|a, b| {
            count.step(*a, "compare", String::new);
            let order = (price(*a), *a).cmp(&(price(*b), *b));
            if desc { order.reverse() } else { order }
        });
    }
    (books, count.0)
}

/// Cut the tree down for drawing: nodes above `SHOW_DEPTH` plus every node the
/// trace touched. A touched node's parent was touched too (a walk goes down
/// from the root), so the result is one connected tree.
pub fn prune(tree: &OrderTree, trace: &Trace) -> PrunedTree {
    let snap = tree.snapshot();
    let by_id: HashMap<u32, &NodeView> = snap.nodes.iter().map(|n| (n.id, n)).collect();
    let mut touch: HashMap<u32, u32> = HashMap::new();
    let mut found: HashSet<u32> = HashSet::new();
    for step in &trace.steps {
        let next = touch.len() as u32;
        touch.entry(step.node).or_insert(next);
        if step.action == "found" {
            found.insert(step.node);
        }
    }
    let keep = |id: u32, depth: u32| depth < SHOW_DEPTH || touch.contains_key(&id);

    let mut nodes = Vec::new();
    let mut stack: Vec<(u32, u32)> = snap.root.map(|r| (r, 0)).into_iter().collect();
    while let Some((id, depth)) = stack.pop() {
        let Some(n) = by_id.get(&id) else { continue };
        let mut hidden = 0;
        let mut child = |c: Option<u32>| match c.and_then(|c| by_id.get(&c)) {
            Some(cn) if keep(cn.id, depth + 1) => Some(cn.id),
            Some(cn) => {
                hidden += cn.size;
                None
            }
            None => None,
        };
        let (left, right) = (child(n.left), child(n.right));
        nodes.push(PrunedNode {
            id,
            price_cents: n.key.0,
            book: n.key.1,
            left,
            right,
            depth,
            hidden,
            touch: touch.get(&id).copied(),
            found: found.contains(&id),
        });
        stack.extend(right.map(|r| (r, depth + 1)));
        stack.extend(left.map(|l| (l, depth + 1)));
    }
    PrunedTree {
        root: snap.root,
        nodes,
        total: tree.len(),
        height: tree.height(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Store;
    use proptest::prelude::*;
    use std::cmp::Reverse;
    use std::sync::OnceLock;

    fn store() -> &'static Store {
        static S: OnceLock<Store> = OnceLock::new();
        S.get_or_init(Store::with_bundled_catalog)
    }

    fn price(i: u32) -> u32 {
        store().catalog().get(i).unwrap().price_cents
    }

    #[test]
    fn clamping_swaps_and_fits_the_shop() {
        assert_eq!(clamp_range(1000, 2000, 699, 4999), (1000, 2000));
        assert_eq!(clamp_range(2000, 1000, 699, 4999), (1000, 2000));
        assert_eq!(clamp_range(-5, 99_999, 699, 4999), (699, 4999));
        assert_eq!(clamp_range(i64::MIN, i64::MAX, 699, 4999), (699, 4999));
        assert_eq!(clamp_range(0, 0, 0, 0), (0, 0));
    }

    #[test]
    fn sort_names_are_checked() {
        assert_eq!(Sort::parse("price_desc"), Ok(Sort::PriceDesc));
        assert!(Sort::parse("evil").unwrap_err().contains("unknown sort"));
    }

    #[test]
    fn the_tree_holds_every_book() {
        assert_eq!(store().tree().len(), store().catalog().len());
    }

    #[test]
    fn price_ascending_starts_with_the_cheapest_book() {
        let r = store().browse("", 0, i64::MAX, Sort::PriceAsc);
        assert_eq!(r.books.len(), store().catalog().len());
        assert_eq!(price(r.books[0]), r.shop_min_cents);
        assert_eq!(price(*r.books.last().unwrap()), r.shop_max_cents);
        assert_eq!(
            (r.cheapest_rank, r.dearest_rank, r.in_range),
            (1, r.books.len(), r.books.len())
        );
        let desc = store().browse("", 0, i64::MAX, Sort::PriceDesc);
        assert_eq!(price(desc.books[0]), r.shop_max_cents);
    }

    #[test]
    fn a_narrow_range_walks_less_than_a_full_sort_and_reports_ranks() {
        let r = store().browse("", 1500, 2599, Sort::PriceAsc);
        assert!(r.price_active && !r.books.is_empty());
        assert!(r.books.iter().all(|b| (1500..=2599).contains(&price(*b))));
        assert_eq!(r.in_range, r.books.len());
        let below = store()
            .catalog()
            .books()
            .iter()
            .filter(|b| b.price_cents < 1500)
            .count();
        assert_eq!(r.cheapest_rank, below + 1);
        assert!(
            (r.tree_trace.len() as u64) < r.naive_steps,
            "{} vs {}",
            r.tree_trace.len(),
            r.naive_steps
        );
    }

    #[test]
    fn default_range_and_default_sort_leave_the_tree_alone() {
        let r = store().browse("saga", 0, i64::MAX, Sort::Relevance);
        assert!(!r.price_active && r.tree_trace.is_empty() && r.tree.nodes.is_empty());
        assert_eq!(r.books, store().search("saga").books);
    }

    #[test]
    fn range_filters_the_search_in_relevance_order() {
        let all = store().search("saga").books;
        let r = store().browse("saga", 1500, 2599, Sort::Relevance);
        let want: Vec<u32> = all
            .into_iter()
            .filter(|b| (1500..=2599).contains(&price(*b)))
            .collect();
        assert_eq!(r.books, want);
        assert!(r.price_active);
    }

    #[test]
    fn a_range_between_two_prices_is_empty_without_panic() {
        let r = store().browse("", 1_000, 1_001, Sort::PriceAsc);
        assert!(r.books.is_empty());
        assert_eq!(r.in_range, 0);
        let none = store().browse("zzzzqq", 0, i64::MAX, Sort::PriceDesc);
        assert!(none.books.is_empty());
    }

    #[test]
    fn an_empty_shop_does_not_panic() {
        let s = Store::new(Catalog::default());
        let r = s.browse("a", -1, 1, Sort::PriceAsc);
        assert!(r.books.is_empty());
        assert_eq!((r.shop_min_cents, r.shop_max_cents, r.in_range), (0, 0, 0));
    }

    #[test]
    fn the_pruned_tree_is_connected_shallow_and_keeps_every_touched_node() {
        let r = store().browse("", 1500, 2599, Sort::PriceAsc);
        let ids: Vec<u32> = r.tree.nodes.iter().map(|n| n.id).collect();
        assert_eq!(ids.first().copied(), r.tree.root);
        let touched: std::collections::HashSet<u32> =
            r.tree_trace.steps.iter().map(|s| s.node).collect();
        for n in &r.tree.nodes {
            assert!(n.depth < SHOW_DEPTH || n.touch.is_some());
            assert_eq!(n.touch.is_some(), touched.contains(&n.id));
            for c in [n.left, n.right].into_iter().flatten() {
                assert!(ids.contains(&c), "child {c} of {} missing", n.id);
            }
        }
        for t in &touched {
            assert!(ids.contains(t), "touched node {t} was pruned");
        }
        let found = r.tree.nodes.iter().filter(|n| n.found).count();
        assert!(found >= r.in_range);
        // The kept nodes plus the hidden keys cover the whole tree.
        let hidden: u32 = r.tree.nodes.iter().map(|n| n.hidden).sum();
        assert_eq!(r.tree.nodes.len() + hidden as usize, r.tree.total);
    }

    fn reference(q: &str, min: i64, max: i64, sort: Sort) -> Vec<u32> {
        let cat = store().catalog();
        let prices: Vec<u32> = cat.books().iter().map(|b| b.price_cents).collect();
        let (smin, smax) = (*prices.iter().min().unwrap(), *prices.iter().max().unwrap());
        let (a, b) = if min > max { (max, min) } else { (min, max) };
        let lo = a.clamp(i64::from(smin), i64::from(smax));
        let hi = b.clamp(i64::from(smin), i64::from(smax));
        let mut v: Vec<u32> = store()
            .search(q)
            .books
            .into_iter()
            .filter(|i| (lo..=hi).contains(&i64::from(price(*i))))
            .collect();
        match sort {
            Sort::Relevance => {}
            Sort::Title => v.sort_by_key(|i| (cat.get(*i).unwrap().title.to_lowercase(), *i)),
            Sort::PriceAsc => v.sort_by_key(|i| (price(*i), *i)),
            Sort::PriceDesc => v.sort_by_key(|i| Reverse((price(*i), *i))),
        }
        v
    }

    fn any_sort() -> impl Strategy<Value = Sort> {
        prop_oneof![
            Just(Sort::Relevance),
            Just(Sort::Title),
            Just(Sort::PriceAsc),
            Just(Sort::PriceDesc)
        ]
    }

    proptest! {
        /// Random queries, ranges (some reversed or out of range) and sorts
        /// return the same books in the same order as filter + sort.
        #[test]
        fn same_books_in_the_same_order_as_filter_and_sort(
            q in "[a-z ]{0,6}",
            min in -1_000i64..9_000,
            max in -1_000i64..9_000,
            sort in any_sort(),
        ) {
            let r = store().browse(&q, min, max, sort);
            prop_assert_eq!(&r.books, &reference(&q, min, max, sort));
            // The ranks are counts over the whole shop.
            let all = store().catalog().books();
            let below = all.iter().filter(|b| b.price_cents < r.min_cents).count();
            let upto = all.iter().filter(|b| b.price_cents <= r.max_cents).count();
            prop_assert_eq!(r.cheapest_rank, below + 1);
            prop_assert_eq!(r.dearest_rank, if r.price_active { upto } else { all.len() });
            // The naive version agrees with the tree.
            if r.price_active {
                let searched = store().search(&q).books;
                let narrowed = r.min_cents > r.shop_min_cents || r.max_cents < r.shop_max_cents;
                let (naive_books, steps) = naive(store().catalog(), &searched, (r.min_cents, r.max_cents), narrowed, sort, &mut Count::default());
                prop_assert_eq!(steps, r.naive_steps);
                if sort.by_price() { prop_assert_eq!(naive_books, r.books); }
            }
        }
    }
}
