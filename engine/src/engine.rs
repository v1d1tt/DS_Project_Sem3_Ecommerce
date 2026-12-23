//! The whole store behind one type. The bridge only calls this.

use crate::catalog::Catalog;
use crate::graph::CoGraph;
use crate::index::Index;
use crate::lru::Lru;
use crate::types::{Card, Listing};

/// How many listings are remembered. Enough for "back" and for filters that go
/// on and off.
const CACHED: usize = 32;

/// The store.
pub struct Engine {
    pub(crate) catalog: Catalog,
    pub(crate) index: Index,
    /// Units sold of each product: the old orders and this visitor's orders.
    pub(crate) units: Vec<u32>,
    /// Which products were in the same old orders.
    pub(crate) together: CoGraph,
    /// Listings by question. Emptied when a price, a stock or an order changes.
    pub(crate) cache: Lru<String, Listing>,
}

impl Engine {
    /// Open the store with a catalogue file.
    pub fn new(catalog_json: &str) -> Result<Self, String> {
        let catalog = Catalog::from_json(catalog_json)?;
        let size = catalog.products.len();
        let mut units = vec![0; size];
        let mut together = CoGraph::new(size);
        for order in &catalog.past {
            for &p in &order.products {
                units[p as usize] += 1;
            }
            together.add_basket(&order.products);
        }
        Ok(Self {
            index: Index::new(&catalog),
            catalog,
            units,
            together,
            cache: Lru::new(CACHED),
        })
    }

    /// The cards of these item numbers, in this order. Unknown numbers are left out.
    pub fn cards(&self, items: &[u32]) -> Vec<Card> {
        let known = items.iter().filter_map(|&i| self.catalog.product(i));
        known.map(|p| self.card(p)).collect()
    }

    /// A card with the first colour in stock in front.
    pub(crate) fn card(&self, product: u32) -> Card {
        self.catalog.card(product, &|_| false)
    }
}
