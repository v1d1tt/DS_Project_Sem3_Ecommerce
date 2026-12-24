//! Help when a query finds nothing: the same query with one limit less, and
//! products that come close.

use crate::catalog::Catalog;
use crate::engine::Engine;
use crate::filters::Key;
use crate::find::Found;
use crate::order::sort_by;
use crate::topk::top_k;
use crate::types::{Card, Query, Rescue};

const MOST_RESCUES: usize = 4;
const MOST_NEAR: usize = 8;

/// The query without one of its limits.
fn one_less(catalog: &Catalog, query: &Query, found: &Found) -> Vec<Rescue> {
    let mut out: Vec<Rescue> = Vec::new();
    let mut offer = |drop: &str, label: String, query: Query| {
        out.push(Rescue {
            drop: drop.into(),
            label,
            total: 0,
            query,
        });
    };
    let mut cut = |on: bool, id: &str, name: &str, change: &dyn Fn(&mut Query)| {
        if on {
            let mut less = query.clone();
            less.page = 1;
            change(&mut less);
            offer(id, format!("Without the {name}"), less);
        }
    };
    let f = &query.filters;
    cut(!f.category.is_empty(), "category", "category", &|q| {
        q.filters.category.clear()
    });
    cut(!f.size_class.is_empty(), "size_class", "size", &|q| {
        q.filters.size_class.clear()
    });
    cut(!f.colour.is_empty(), "colour", "colour", &|q| {
        q.filters.colour.clear()
    });
    cut(f.price.is_some(), "price", "price limit", &|q| {
        q.filters.price = None
    });
    cut(f.width.is_some(), "width", "width limit", &|q| {
        q.filters.width = None
    });
    cut(f.depth.is_some(), "depth", "depth limit", &|q| {
        q.filters.depth = None
    });
    cut(f.height.is_some(), "height", "height limit", &|q| {
        q.filters.height = None
    });
    cut(f.fits.is_some(), "fits", "space limit", &|q| {
        q.filters.fits = None
    });
    cut(!f.maker.is_empty(), "maker", "maker", &|q| {
        q.filters.maker.clear()
    });
    cut(!f.material.is_empty(), "material", "material", &|q| {
        q.filters.material.clear()
    });
    cut(f.rating.is_some(), "rating", "rating", &|q| {
        q.filters.rating = None
    });
    cut(f.sale, "sale", "offer filter", &|q| q.filters.sale = false);
    cut(f.in_stock, "in_stock", "stock filter", &|q| {
        q.filters.in_stock = false
    });
    cut(f.is_new, "is_new", "filter for new things", &|q| {
        q.filters.is_new = false
    });
    for id in f.attributes.keys() {
        let known = catalog.attributes.iter().find(|a| a.id == *id);
        let name = known.map_or(id, |a| &a.name);
        let name = format!("filter \u{201c}{name}\u{201d}");
        cut(true, id, &name, &|q| {
            q.filters.attributes.remove(id);
        });
    }
    for r in &found.readings {
        let mut less = query.clone();
        less.page = 1;
        less.text = r.without.clone();
        let label = format!("Without \u{201c}{}\u{201d}", r.phrase);
        offer("text", label, less);
    }
    out
}

impl Engine {
    /// Up to four queries with one limit less that find something, the most
    /// products first. Leaving the department or the words comes last: that is a
    /// different question.
    pub(crate) fn rescue(&self, query: &Query, found: &Found) -> Vec<Rescue> {
        let count = |mut r: Rescue| {
            r.total = self.find(&r.query).sets.all.count();
            (r.total > 0).then_some(r)
        };
        let limits = one_less(&self.catalog, query, found)
            .into_iter()
            .filter_map(count);
        let mut out: Vec<Rescue> = limits.collect();
        sort_by(&mut out, &|a, b| b.total.cmp(&a.total));
        let mut wider = Vec::new();
        if query.department.is_some() {
            let mut less = query.clone();
            less.page = 1;
            less.department = None;
            wider.push(("department", "In the whole store", less));
        }
        if !query.text.trim().is_empty() {
            let mut less = query.clone();
            less.page = 1;
            less.text.clear();
            wider.push(("words", "Without the words", less));
        }
        for (drop, label, query) in wider {
            out.extend(count(Rescue {
                drop: drop.into(),
                label: label.into(),
                total: 0,
                query,
            }));
        }
        out.truncate(MOST_RESCUES);
        out
    }

    /// Products that miss the limits by the least. A list filter is met or not; a
    /// number can be missed by a little.
    pub(crate) fn near(&self, query: &Query, found: &Found) -> Vec<Card> {
        let department = self.in_department(query.department.as_deref());
        let within = match &found.matched {
            Some(matched) if matched.count() > 0 => matched,
            // Words that nothing has: nothing comes close to them.
            Some(_) => return Vec::new(),
            None if found.sets.active.is_empty() => return Vec::new(),
            None => &department,
        };
        let scored = within.iter().map(|p| {
            let mut missed = if department.has(p) { 0.0 } else { 1.0 };
            for (key, bits) in &found.sets.active {
                if !bits.has(p) {
                    missed += self.gap(*key, p, found);
                }
            }
            let close = u32::MAX - (missed * 1_000_000.0) as u32;
            let live = u64::from(self.index.in_stock.has(p));
            let good = found
                .scores
                .as_ref()
                .map_or(self.units[p as usize], |s| s[p as usize]);
            (((live << 32) + u64::from(close), good), p)
        });
        let best = top_k(scored, MOST_NEAR);
        best.iter()
            .map(|&(_, p)| self.found_card(found, p))
            .collect()
    }

    /// How far a product is from one limit, from 0 to 1.
    fn gap(&self, key: Key, p: u32, found: &Found) -> f64 {
        let column = match key {
            Key::Price => &self.index.price,
            Key::Width => &self.index.width,
            Key::Depth => &self.index.depth,
            Key::Height => &self.index.height,
            Key::Longest => &self.index.longest,
            _ => return 1.0,
        };
        let (Some((lo, hi)), Some(v)) = (found.limits.ends(key), column.get(p)) else {
            return 1.0;
        };
        let wrong = lo.saturating_sub(v).max(v.saturating_sub(hi));
        let end = if v < lo { lo } else { hi };
        (f64::from(wrong) / f64::from(end.max(1))).min(1.0)
    }
}
