//! The whole store behind one type. The bridge only calls this.

use crate::catalog::{Catalog, SizeChoice};
use crate::graph::CoGraph;
use crate::index::Index;
use crate::lru::Lru;
use crate::search::Search;
use crate::shop::Visitor;
use crate::text;
use crate::types::{Card, Listing};
use std::collections::{HashMap, HashSet};

/// How many listings are remembered. Enough for "back" and for filters that go
/// on and off.
pub(crate) const CACHED: usize = 32;

/// The store.
pub struct Engine {
    pub(crate) catalog: Catalog,
    pub(crate) index: Index,
    /// Units sold of each product: the old orders and this visitor's orders.
    pub(crate) units: Vec<u32>,
    /// The same without this visitor.
    pub(crate) past_units: Vec<u32>,
    /// The units of the best seller.
    pub(crate) most_units: u32,
    pub(crate) search: Search,
    /// Colour names of one word that a shopper may use as a filter.
    pub(crate) colour_names: HashSet<String>,
    /// Which products were in the same old orders.
    pub(crate) together: CoGraph,
    /// Listings by question. Emptied when a price, a stock or an order changes.
    pub(crate) cache: Lru<String, Listing>,
    pub(crate) visitor: Visitor,
    /// The stock of every variant in the catalogue file.
    pub(crate) first_stock: Vec<u32>,
    /// The sizes, with their prices, of every product that got a new price.
    pub(crate) first_sizes: HashMap<u32, Vec<SizeChoice>>,
}

/// Colour names of one word that at least two products have, without the words
/// that mean something else first: materials and synonyms.
fn colour_names(catalog: &Catalog) -> HashSet<String> {
    let mut seen: HashSet<(String, u32)> = HashSet::new();
    let mut products: HashMap<String, u32> = HashMap::new();
    for p in &catalog.products {
        for c in &p.colours {
            if let [word] = text::words(&c.name).as_slice()
                && seen.insert((word.clone(), p.item))
            {
                *products.entry(word.clone()).or_default() += 1;
            }
        }
    }
    let materials = catalog.products.iter().flat_map(|p| &p.materials);
    let taken = materials.chain(catalog.synonyms.iter().flatten());
    let taken: HashSet<String> = taken.flat_map(|t| text::words(t)).collect();
    let common = products
        .into_iter()
        .filter(|(word, of)| *of >= 2 && !taken.contains(word));
    common.map(|(word, _)| word).collect()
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
            search: Search::new(&catalog),
            colour_names: colour_names(&catalog),
            most_units: units.iter().copied().max().unwrap_or(0),
            first_stock: catalog.variants.iter().map(|v| v.stock).collect(),
            first_sizes: HashMap::new(),
            catalog,
            past_units: units.clone(),
            units,
            together,
            cache: Lru::new(CACHED),
            visitor: Visitor::default(),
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
