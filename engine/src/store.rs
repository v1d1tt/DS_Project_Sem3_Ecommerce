//! The store: the catalog plus every structure built over it.

use crate::avl::OrderTree;
use crate::browse::{self, BrowseResult, Sort};
use crate::catalog::Catalog;
use crate::search::{self, SearchResult};
use crate::session::{Event, ReplayReport, Session, SessionView};
use crate::trie::Trie;

/// The real catalog, compiled into the engine.
pub const CATALOG_JSON: &str = include_str!("../../catalog/books.json");

pub struct Store {
    catalog: Catalog,
    trie: Trie,
    session: Session,
    tree: OrderTree,
}

impl Store {
    pub fn new(catalog: Catalog) -> Self {
        let trie = search::build(&catalog);
        let tree = browse::build_tree(&catalog);
        Self {
            catalog,
            trie,
            tree,
            session: Session::new(),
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
        self.session.apply(&self.catalog, event)
    }

    /// Rebuild the visitor's state from an event log (ADR 0002).
    pub fn replay(&mut self, events: Vec<Event>) -> ReplayReport {
        self.session.replay(&self.catalog, events)
    }

    /// Every placed basket (the visitor's and the simulated ones), oldest first,
    /// as lists of book indices. Slice 06 builds the co-purchase graph from these.
    pub fn baskets(&self) -> Vec<Vec<u32>> {
        self.session.baskets()
    }

    /// The visitor's state now.
    pub fn session_view(&self) -> SessionView {
        self.session.snapshot(&self.catalog)
    }
}
