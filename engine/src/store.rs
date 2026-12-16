//! The store: the catalog plus every structure built over it.

use crate::avl::OrderTree;
use crate::browse::{self, BrowseResult, Sort};
use crate::catalog::Catalog;
use crate::recs::{AlsoBought, Bestsellers, Sales};
use crate::search::{self, SearchResult};
use crate::session::{Compacted, Event, ReplayReport, Session, SessionView};
use crate::trie::Trie;

/// The real catalog, compiled into the engine.
pub const CATALOG_JSON: &str = include_str!("../../catalog/books.json");

pub struct Store {
    catalog: Catalog,
    trie: Trie,
    session: Session,
    tree: OrderTree,
    sales: Sales,
}

impl Store {
    pub fn new(catalog: Catalog) -> Self {
        let trie = search::build(&catalog);
        let tree = browse::build_tree(&catalog);
        let sales = Sales::new(&catalog);
        Self {
            catalog,
            trie,
            tree,
            session: Session::new(),
            sales,
        }
    }

    /// The store over the real catalog. Panics only if the bundled JSON is
    /// broken, which a unit test rules out.
    pub fn with_bundled_catalog() -> Self {
        Self::new(Catalog::from_json(CATALOG_JSON).expect("bundled catalog is valid"))
    }

    pub fn catalog(&self) -> &Catalog {
        &self.catalog
    }

    /// The price tree over every book (slice 03).
    pub fn tree(&self) -> &OrderTree {
        &self.tree
    }

    /// Search as you type (slice 02).
    pub fn search(&self, query: &str) -> SearchResult {
        search::search(&self.trie, &self.catalog, query)
    }

    /// Search, then sort by `sort` and keep prices in `min_cents..=max_cents`
    /// (slice 03). A reversed range is swapped; both ends are clamped to the
    /// shop's prices.
    pub fn browse(&self, query: &str, min_cents: i64, max_cents: i64, sort: Sort) -> BrowseResult {
        browse::browse(
            &self.trie,
            &self.tree,
            &self.catalog,
            query,
            min_cents,
            max_cents,
            sort,
        )
    }

    /// Apply one visitor event (slice 04). An invalid event is an error and changes nothing.
    pub fn apply(&mut self, event: Event) -> Result<SessionView, String> {
        let view = self.session.apply(&self.catalog, event)?;
        self.sync_sales();
        Ok(view)
    }

    /// Rebuild the visitor's state from an event log (ADR 0002). `None` is an
    /// entry that could not be read as an event; it is skipped. A log longer
    /// than [`MAX_LOG`](crate::session::MAX_LOG) is an error and changes nothing.
    pub fn replay(&mut self, log: Vec<Option<Event>>) -> Result<ReplayReport, String> {
        let report = self.session.replay(&self.catalog, log)?;
        self.rebuild_sales();
        Ok(report)
    }

    /// Replace the session with a replay of its shortest log, and give the
    /// log for the page to save (ADR 0002).
    pub fn compact(&mut self) -> Result<Compacted, String> {
        let compacted = self.session.compact(&self.catalog)?;
        self.rebuild_sales();
        Ok(compacted)
    }

    /// The hash of the catalog's book ids that the page saves with the log.
    pub fn catalog_fingerprint(&self) -> String {
        self.catalog.fingerprint()
    }

    /// The session started over, so the graph and the counts do too.
    fn rebuild_sales(&mut self) {
        self.sales = Sales::new(&self.catalog);
        self.sync_sales();
    }

    /// Feed the orders placed since the last call to the graph and the counts.
    /// Orders are never removed, so the new ones are the tail of the list.
    fn sync_sales(&mut self) {
        for order in &self.session.orders()[self.sales.order_count()..] {
            self.sales.add_order(&order.lines);
        }
    }

    /// Books bought with `book`, from every placed order (slice 06). An
    /// unknown book is an error.
    pub fn also_bought(&self, book: u32) -> Result<AlsoBought, String> {
        self.sales.also_bought(&self.catalog, book)
    }

    /// The `k` best sellers (clamped to 1..=10), from every placed order.
    pub fn bestsellers(&self, k: u32) -> Bestsellers {
        self.sales.bestsellers(&self.catalog, k)
    }

    /// The counts behind both answers, for tests.
    pub fn sales(&self) -> &Sales {
        &self.sales
    }

    /// Every placed basket (the visitor's and the simulated ones), oldest first,
    /// as lists of book indices. The co-purchase graph is built from the same orders.
    pub fn baskets(&self) -> Vec<Vec<u32>> {
        self.session.baskets()
    }

    /// The visitor's state now.
    pub fn session_view(&self) -> SessionView {
        self.session.snapshot(&self.catalog)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    use std::collections::HashMap;

    fn add(book: u32) -> Event {
        Event::CartAdd { v: 1, book, qty: 2 }
    }
    const CHECKOUT: Event = Event::Checkout {
        v: 1,
        express: false,
    };

    #[test]
    fn checkout_and_simulate_feed_the_graph_and_serve_does_not_change_it() {
        let mut s = Store::with_bundled_catalog();
        assert!(s.also_bought(0).unwrap().items.is_empty());
        assert!(s.bestsellers(5).items.is_empty());
        for e in [add(3), add(4), CHECKOUT] {
            s.apply(e).unwrap();
        }
        let r = s.also_bought(3).unwrap();
        assert_eq!(
            (r.items.len(), r.items[0].book, r.items[0].count),
            (1, 4, 1)
        );
        assert_eq!(s.bestsellers(5).items.len(), 2);
        // A refused event changes nothing.
        assert!(s.apply(CHECKOUT).is_err());
        assert_eq!(s.sales().order_count(), 1);
        s.apply(Event::Simulate {
            v: 1,
            seed: 7,
            count: 20,
        })
        .unwrap();
        assert_eq!(s.sales().order_count(), 21);
        let before = (s.also_bought(3).unwrap().items, s.bestsellers(10).items);
        s.apply(Event::Serve { v: 1 }).unwrap();
        s.apply(Event::Serve { v: 1 }).unwrap();
        s.apply(Event::Unserve { v: 1 }).unwrap();
        assert_eq!(
            before,
            (s.also_bought(3).unwrap().items, s.bestsellers(10).items)
        );
        assert!(s.also_bought(200).is_err());
    }

    fn desk_event() -> impl Strategy<Value = Event> {
        prop_oneof![
            5 => (0u32..8).prop_map(add),
            3 => any::<bool>().prop_map(|express| Event::Checkout { v: 1, express }),
            2 => Just(Event::Serve { v: 1 }),
            1 => Just(Event::Unserve { v: 1 }),
            1 => (any::<u32>(), 1u32..5).prop_map(|(seed, count)| Event::Simulate { v: 1, seed, count }),
        ]
    }

    proptest! {
        /// Applying events one by one and replaying the whole log build the
        /// same graph, and both agree with pair counting over `baskets()`.
        #[test]
        fn replay_builds_the_same_graph(events in prop::collection::vec(desk_event(), 0..60)) {
            let mut one_by_one = Store::with_bundled_catalog();
            for e in &events {
                let _ = one_by_one.apply(e.clone());
            }
            let mut replayed = Store::with_bundled_catalog();
            // Start from a used store to prove a replay starts over.
            let _ = replayed.apply(add(0));
            let _ = replayed.apply(CHECKOUT);
            replayed.replay(events.into_iter().map(Some).collect()).unwrap();

            let mut pairs: HashMap<(u32, u32), u32> = HashMap::new();
            for basket in one_by_one.baskets() {
                for (i, &a) in basket.iter().enumerate() {
                    for &b in &basket[i + 1..] {
                        *pairs.entry((a.min(b), a.max(b))).or_default() += 1;
                    }
                }
            }
            prop_assert_eq!(one_by_one.sales().order_count(), one_by_one.baskets().len());
            for a in 0..one_by_one.catalog().len() as u32 {
                let x = one_by_one.also_bought(a).unwrap();
                let y = replayed.also_bought(a).unwrap();
                prop_assert_eq!(&x.drawn, &y.drawn);
                prop_assert_eq!(x.neighbours, y.neighbours);
                for item in &x.drawn {
                    let w = pairs[&(a.min(item.book), a.max(item.book))];
                    prop_assert_eq!(item.count, w);
                }
            }
            prop_assert_eq!(one_by_one.bestsellers(10).items, replayed.bestsellers(10).items);
        }
    }
}
