//! The store: the catalog plus every structure built over it.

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
}

impl Store {
    pub fn new(catalog: Catalog) -> Self {
        let trie = search::build(&catalog);
        Self {
            catalog,
            trie,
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

    /// Search as you type (slice 02).
    pub fn search(&self, query: &str) -> SearchResult {
        search::search(&self.trie, &self.catalog, query)
    }

    /// Apply one visitor event (slice 04). An invalid event is an error and changes nothing.
    pub fn apply(&mut self, event: Event) -> Result<SessionView, String> {
        self.session.apply(&self.catalog, event)
    }

    /// Rebuild the visitor's state from an event log (ADR 0002).
    pub fn replay(&mut self, events: Vec<Event>) -> ReplayReport {
        self.session.replay(&self.catalog, events)
    }

    /// The visitor's state now.
    pub fn session_view(&self) -> SessionView {
        self.session.snapshot(&self.catalog)
    }
}
