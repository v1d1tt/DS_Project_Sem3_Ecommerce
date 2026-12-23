//! One question to the store, one page of products.
//!
//! The order of work: words and department give a base set, every filter gives a
//! set, the facets count, and a small heap picks the page.

use crate::bits::Bits;
use crate::catalog::Colour;
use crate::engine::Engine;
use crate::facets::facets;
use crate::filters::{Limits, Sets, sets};
use crate::text;
use crate::topk::top_k;
use crate::types::{Card, Correction, Listing, Query, Reading, Sort, Space};

/// The most products on one page.
const MOST_PER_PAGE: u32 = 200;

/// What a query means, before it is cut into pages.
pub(crate) struct Found {
    pub limits: Limits,
    pub sort: Sort,
    pub sets: Sets,
    /// How well each product matches the words; none without words.
    pub scores: Option<Vec<u32>>,
    pub readings: Vec<Reading>,
    pub corrected: Vec<Correction>,
    pub partial: bool,
    /// Words that can name a colour, for the choice of the photo.
    pub words: Vec<String>,
}

/// Does a colour carry one of these filter values: its family or a word of its name?
fn is_colour(colour: &Colour, wanted: &[String]) -> bool {
    wanted.contains(&colour.family)
        || (!wanted.is_empty() && text::words(&colour.name).iter().any(|w| wanted.contains(w)))
}

impl Engine {
    /// One page of products with facets, readings and help when nothing is found.
    pub fn browse(&mut self, query: &Query) -> Listing {
        // The text form of a query is a complete and stable key.
        let key = serde_json::to_string(query).unwrap_or_default();
        if let Some(known) = self.cache.get(&key) {
            return known.clone();
        }
        let listing = self.listing(query);
        self.cache.put(key, listing.clone());
        listing
    }

    fn listing(&self, query: &Query) -> Listing {
        let found = self.find(query);
        let total = found.sets.all.count();
        let per_page = query.per_page.clamp(1, MOST_PER_PAGE);
        let pages = total.div_ceil(per_page).max(1);
        let page = query.page.clamp(1, pages);
        let first = ((page - 1) * per_page) as usize;
        let best = self.ranked(&found, first + per_page as usize);
        let cards = best.iter().skip(first);
        Listing {
            total,
            page,
            pages,
            cards: cards.map(|&p| self.found_card(&found, p)).collect(),
            facets: facets(&self.catalog, &self.index, &found.sets, &found.limits),
            readings: found.readings,
            corrected: found.corrected,
            partial: found.partial,
            rescue: Vec::new(),
            near: Vec::new(),
        }
    }

    /// What the text, the department and the filters of a query give.
    pub(crate) fn find(&self, query: &Query) -> Found {
        let base = self.in_department(query.department.as_deref());
        let limits = Limits {
            filters: query.filters.clone(),
            longest: None,
        };
        Found {
            sets: sets(&self.catalog, &self.index, base, &limits),
            limits,
            sort: query.sort,
            scores: None,
            readings: Vec::new(),
            corrected: Vec::new(),
            partial: false,
            words: Vec::new(),
        }
    }

    /// The products of a department; all products without one.
    pub(crate) fn in_department(&self, department: Option<&str>) -> Bits {
        match department {
            None => Bits::all(self.index.size),
            Some(id) => {
                let known = self.index.department.get(id).cloned();
                known.unwrap_or_else(|| Bits::none(self.index.size))
            }
        }
    }

    /// The best `most` products of a result, best first.
    pub(crate) fn ranked(&self, found: &Found, most: usize) -> Vec<u32> {
        let scores = found.scores.as_deref();
        let fits = found
            .limits
            .filters
            .fits
            .filter(|_| found.sort == Sort::Best);
        let scored = found
            .sets
            .all
            .iter()
            .map(|p| (self.score(p, found.sort, scores, fits), p));
        top_k(scored, most).into_iter().map(|(_, p)| p).collect()
    }

    /// One number that sorts a product: higher comes first. The highest bit says
    /// "can be bought", so sold out products go last in every sort.
    fn score(&self, p: u32, sort: Sort, scores: Option<&[u32]>, fits: Option<Space>) -> u64 {
        let product = &self.catalog.products[p as usize];
        let units = self.units[p as usize];
        let low_first = |v: u32| u32::MAX - v;
        let key = match sort {
            Sort::Best => scores.map_or(units, |s| s[p as usize]),
            Sort::Popular => units,
            Sort::PriceUp => low_first(product.cheapest().price),
            Sort::PriceDown => product.cheapest().price,
            Sort::Rating => product.rating10(),
            Sort::Newest => product.added,
            Sort::SmallFirst => low_first(product.longest()),
            Sort::LargeFirst => product.longest(),
        };
        let filled = fits.map_or(0.0, |space| self.index.fill(p, &space));
        let filled = (filled * 1_000_000.0) as u64;
        u64::from(self.index.in_stock.has(p)) << 63 | filled << 32 | u64::from(key)
    }

    /// A card with the colour in front that the shopper asked for.
    pub(crate) fn found_card(&self, found: &Found, product: u32) -> Card {
        let filter = &found.limits.filters.colour;
        self.catalog.card(product, &|c| {
            is_colour(c, filter) || is_colour(c, &found.words)
        })
    }

    /// The products that sell best, in a department or a category if one is given.
    pub fn popular(
        &self,
        department: Option<&str>,
        category: Option<&str>,
        count: u32,
    ) -> Vec<Card> {
        let mut within = self.in_department(department);
        if let Some(id) = category {
            let known = self.index.category.get(id).cloned();
            within.and(&known.unwrap_or_else(|| Bits::none(self.index.size)));
        }
        let scored = within
            .iter()
            .map(|p| (self.score(p, Sort::Popular, None, None), p));
        let best = top_k(scored, count.min(MOST_PER_PAGE) as usize);
        best.iter().map(|&(_, p)| self.card(p)).collect()
    }
}
