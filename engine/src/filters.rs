//! From the filters of a query to sets of products.
//!
//! Every active filter becomes one set. A listing is what all sets share; a
//! facet counts with every set but its own, so that a shopper can add a second
//! colour to the first one.

use crate::bits::Bits;
use crate::catalog::Catalog;
use crate::index::{Index, ends};
use crate::types::{Filters, Range};

/// The name of one filter.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Key {
    Category,
    SizeClass,
    Colour,
    Price,
    /// Place of the attribute in the catalogue.
    Attribute(usize),
    Maker,
    Material,
    Rating,
    Sale,
    InStock,
    IsNew,
    Width,
    Depth,
    Height,
    Longest,
    Fits,
}

/// All limits of one query: the filters of the page and the limits in the text.
#[derive(Debug, Clone, Default)]
pub struct Limits {
    pub filters: Filters,
    /// Ranges that were read in the text. They count together with the filters:
    /// "under $60" in the text does not undo a price filter of $20 to $40.
    pub text: Vec<(Key, (u32, u32))>,
}

impl Limits {
    /// The lowest and highest number that pass, for prices and lengths.
    pub fn ends(&self, key: Key) -> Option<(u32, u32)> {
        let f = &self.filters;
        let filter = match key {
            Key::Price => f.price,
            Key::Width => f.width,
            Key::Depth => f.depth,
            Key::Height => f.height,
            _ => None,
        };
        let text = self.text.iter().filter(|(k, _)| *k == key).map(|t| t.1);
        let all = ends(filter).into_iter().chain(text);
        all.reduce(|a, b| (a.0.max(b.0), a.1.min(b.1)))
    }
}

/// One set per active filter, and what they share.
#[derive(Debug, Clone)]
pub struct Sets {
    /// Before any filter: the department and the words.
    pub base: Bits,
    pub active: Vec<(Key, Bits)>,
    /// After all filters.
    pub all: Bits,
}

impl Sets {
    /// The products that pass every filter but this one.
    pub fn without(&self, key: Key) -> Bits {
        if self.active.iter().all(|(k, _)| *k != key) {
            return self.all.clone();
        }
        let mut out = self.base.clone();
        for (_, bits) in self.active.iter().filter(|(k, _)| *k != key) {
            out.and(bits);
        }
        out
    }
}

/// Read "400..500", "400.." or "..500".
pub fn attribute_range(value: &str) -> Option<(u32, u32)> {
    let (from, to) = value.split_once("..")?;
    let end = |s: &str| {
        if s.is_empty() {
            Some(None)
        } else {
            s.parse().ok().map(Some)
        }
    };
    let (from, to) = (end(from)?, end(to)?);
    ends(Some(Range { from, to }))
}

/// The sets of all active filters over the products in `base`.
pub fn sets(catalog: &Catalog, index: &Index, base: Bits, limits: &Limits) -> Sets {
    let f = &limits.filters;
    let size = index.size;
    let mut active = Vec::new();
    let lists = [
        (Key::Category, &index.category, &f.category),
        (Key::Maker, &index.maker, &f.maker),
        (Key::Material, &index.material, &f.material),
    ];
    for (key, values, ids) in lists {
        if !ids.is_empty() {
            active.push((key, values.any(ids, size)));
        }
    }
    if !f.size_class.is_empty() {
        let ids: Vec<String> = f.size_class.iter().map(u32::to_string).collect();
        active.push((Key::SizeClass, index.size_class.any(&ids, size)));
    }
    if !f.colour.is_empty() {
        let mut bits = Bits::none(size);
        for id in &f.colour {
            let known = index.colour.get(id).or_else(|| index.colour_word.get(id));
            if let Some(b) = known {
                bits.or(b);
            }
        }
        active.push((Key::Colour, bits));
    }
    let ranges = [
        (Key::Price, &index.price),
        (Key::Width, &index.width),
        (Key::Depth, &index.depth),
        (Key::Height, &index.height),
        (Key::Longest, &index.longest),
    ];
    for (key, column) in ranges {
        if let Some(ends) = limits.ends(key) {
            active.push((key, column.between(ends)));
        }
    }
    if let Some(space) = f
        .fits
        .filter(|s| [s.w, s.d, s.h].iter().any(Option::is_some))
    {
        active.push((Key::Fits, index.fits(&space)));
    }
    if let Some(least) = f.rating.filter(|r| *r > 0.0) {
        // 1.1 * 10 is a little more than 11 for a computer.
        let from = (least * 10.0 - 1e-6).ceil() as u32;
        active.push((Key::Rating, index.rating.between((from, u32::MAX))));
    }
    let flags = [
        (Key::Sale, f.sale, &index.sale),
        (Key::InStock, f.in_stock, &index.in_stock),
        (Key::IsNew, f.is_new, &index.is_new),
    ];
    for (key, on, bits) in flags {
        if on {
            active.push((key, bits.clone()));
        }
    }
    for (id, values) in f.attributes.iter().filter(|(_, v)| !v.is_empty()) {
        // An attribute that does not exist matches nothing.
        let at = catalog.attributes.iter().position(|a| a.id == *id);
        let mut bits = Bits::none(size);
        if let Some(a) = at.map(|i| &index.attributes[i]) {
            bits = a.values.any(values, size);
            for ends in values.iter().filter_map(|v| attribute_range(v)) {
                if let Some(c) = &a.column {
                    bits.or(&c.between(ends));
                }
            }
        }
        active.push((Key::Attribute(at.unwrap_or(usize::MAX)), bits));
    }
    let mut all = base.clone();
    for (_, bits) in &active {
        all.and(bits);
    }
    Sets { base, active, all }
}
