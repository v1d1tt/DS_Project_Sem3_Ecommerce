//! The store: the catalog plus every structure built over it.

use crate::catalog::Catalog;

/// The real catalog, compiled into the engine.
pub const CATALOG_JSON: &str = include_str!("../../catalog/books.json");

pub struct Store {
    catalog: Catalog,
}

impl Store {
    pub fn new(catalog: Catalog) -> Self {
        Self { catalog }
    }

    /// The store over the real catalog. Panics only if the bundled JSON is
    /// broken, which a unit test rules out.
    pub fn with_bundled_catalog() -> Self {
        Self::new(Catalog::from_json(CATALOG_JSON).expect("bundled catalog is valid"))
    }

    pub fn catalog(&self) -> &Catalog {
        &self.catalog
    }
}
