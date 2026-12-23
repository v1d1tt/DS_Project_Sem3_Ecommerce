//! The filter index: which products have which value.
//!
//! Values from a list (makers, colours, sizes 1 to 10) have a bit set each.
//! Numbers (prices, lengths) live in a `Column`: an ordered tree that finds a
//! range without a look at every product. A change of price or stock only
//! touches the entries of that product.

use crate::avl::OrderTree;
use crate::bits::Bits;
use crate::catalog::{AttributeKind, Catalog};
use crate::order::sort_by;
use crate::text;
use crate::types::{Range, Space};
use std::cmp::Ordering;
use std::collections::HashMap;

/// Wall things thinner than this hang flat: turning them makes no sense.
const FLAT: u32 = 150;
/// How many steps a slider shows.
pub const BARS: u64 = 16;

/// One value and the products that have it.
#[derive(Debug, Clone)]
pub struct Value {
    pub id: String,
    pub name: String,
    pub swatch: Option<String>,
    pub bits: Bits,
}

/// All values of one filter, in the order the page shows them.
#[derive(Debug, Clone, Default)]
pub struct Values {
    pub list: Vec<Value>,
    by_id: HashMap<String, usize>,
}

impl Values {
    /// Add a product to the value `id`, which is made when it is new.
    fn add(&mut self, id: &str, size: usize, product: u32) -> &mut Value {
        let at = *self.by_id.entry(id.to_string()).or_insert_with(|| {
            self.list.push(Value {
                id: id.to_string(),
                name: capital(id),
                swatch: None,
                bits: Bits::none(size),
            });
            self.list.len() - 1
        });
        let value = &mut self.list[at];
        value.bits.set(product, true);
        value
    }

    fn sort(&mut self, compare: &dyn Fn(&Value, &Value) -> Ordering) {
        sort_by(&mut self.list, compare);
        let ids = self.list.iter().enumerate();
        self.by_id = ids.map(|(i, v)| (v.id.clone(), i)).collect();
    }

    /// Most products first, then by name.
    fn sort_by_use(&mut self) {
        self.sort(&|a, b| {
            let by_use = b.bits.count().cmp(&a.bits.count());
            by_use.then_with(|| a.name.cmp(&b.name))
        });
    }

    /// The products with this value.
    pub fn get(&self, id: &str) -> Option<&Bits> {
        self.by_id.get(id).map(|&i| &self.list[i].bits)
    }

    /// The products with at least one of these values.
    pub fn any<'a>(&self, ids: impl IntoIterator<Item = &'a String>, size: usize) -> Bits {
        let mut out = Bits::none(size);
        for bits in ids.into_iter().filter_map(|id| self.get(id)) {
            out.or(bits);
        }
        out
    }
}

/// "cast iron" to "Cast iron".
pub fn capital(text: &str) -> String {
    let mut chars = text.chars();
    let first = chars.next().map(|c| c.to_uppercase().to_string());
    first.unwrap_or_default() + chars.as_str()
}

/// What a slider shows about some products.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Spread {
    pub min: u32,
    pub max: u32,
    pub bars: Vec<u32>,
}

/// One number per product, with a tree over the numbers.
#[derive(Debug, Clone, Default)]
pub struct Column {
    values: Vec<Option<u32>>,
    tree: OrderTree,
}

impl Column {
    fn new(values: Vec<Option<u32>>) -> Self {
        let mut tree = OrderTree::new();
        for (i, v) in values.iter().enumerate() {
            if let Some(v) = v {
                tree.insert((*v, i as u32));
            }
        }
        Self { values, tree }
    }

    /// The number of this product.
    pub fn get(&self, product: u32) -> Option<u32> {
        self.values.get(product as usize).copied().flatten()
    }

    /// Change the number of one product.
    pub fn set(&mut self, product: u32, value: Option<u32>) {
        let Some(slot) = self.values.get_mut(product as usize) else {
            return;
        };
        if let Some(old) = std::mem::replace(slot, value) {
            self.tree.remove((old, product));
        }
        if let Some(new) = value {
            self.tree.insert((new, product));
        }
    }

    /// The products with a number from `lo` to `hi`, both included.
    pub fn between(&self, (lo, hi): (u32, u32)) -> Bits {
        let mut out = Bits::none(self.values.len());
        let mut add = |(_, product)| out.set(product, true);
        self.tree.range((lo, 0), (hi, u32::MAX), &mut add);
        out
    }

    /// Lowest and highest number of the products in `within`, and how many
    /// products each of 16 equal steps has. For the whole store the ranks of the
    /// tree answer this; for a part of it every product in the part is read once.
    pub fn spread(&self, within: &Bits) -> Option<Spread> {
        if within.count() as usize == self.values.len() {
            let min = self.tree.select(0)?.0;
            let max = self.tree.select(self.tree.len() - 1)?.0;
            let below = |step: u64| {
                let start = u64::from(min) + (step * u64::from(max - min)).div_ceil(BARS);
                self.tree.rank((start as u32, 0)) as u32
            };
            let mut ends: Vec<u32> = (0..BARS).map(below).collect();
            ends.push(self.tree.len() as u32);
            if min == max {
                ends[1..].fill(self.tree.len() as u32);
            }
            let bars = ends.windows(2).map(|w| w[1] - w[0]).collect();
            return Some(Spread { min, max, bars });
        }
        let values = || within.iter().filter_map(|p| self.get(p));
        let (min, max) = values().fold(None, |ends, v| match ends {
            None => Some((v, v)),
            Some((lo, hi)) => Some((v.min(lo), v.max(hi))),
        })?;
        let mut bars = vec![0; BARS as usize];
        for v in values() {
            let step = u64::from(v - min) * BARS / u64::from(max - min).max(1);
            bars[step.min(BARS - 1) as usize] += 1;
        }
        Some(Spread { min, max, bars })
    }
}

/// The values of one attribute. Numbers also have a column, for sliders.
#[derive(Debug, Clone)]
pub struct AttributeIndex {
    pub values: Values,
    pub column: Option<Column>,
}

/// Every filter of the store.
#[derive(Debug, Clone)]
pub struct Index {
    /// Number of products.
    pub size: usize,
    pub department: Values,
    pub category: Values,
    pub size_class: Values,
    /// Colour families.
    pub colour: Values,
    /// Every word in a colour name: "navy", "brushed", "brass".
    pub colour_word: Values,
    pub maker: Values,
    pub material: Values,
    /// In the order of the catalogue.
    pub attributes: Vec<AttributeIndex>,
    pub sale: Bits,
    pub in_stock: Bits,
    pub is_new: Bits,
    /// May stand either way round.
    pub turns: Bits,
    pub price: Column,
    pub width: Column,
    pub depth: Column,
    pub height: Column,
    pub longest: Column,
    /// Rating times ten; none without reviews.
    pub rating: Column,
}

/// The ends of a range as whole numbers, or nothing when it does not limit.
pub fn ends(range: Option<Range>) -> Option<(u32, u32)> {
    let real = |v: Option<f64>| v.filter(|v| v.is_finite());
    let range = range?;
    let (from, to) = (real(range.from), real(range.to));
    if from.is_none() && to.is_none() {
        return None;
    }
    // `as` stops at 0 and at the largest number.
    let lo = from.map_or(0, |v| v.ceil() as u32);
    let hi = to.map_or(u32::MAX, |v| v.floor() as u32);
    Some(if from > to && to.is_some() {
        (hi, lo)
    } else {
        (lo, hi)
    })
}

/// A side of a space, or nothing when it does not limit.
fn side(v: Option<f64>) -> Option<u32> {
    v.filter(|v| v.is_finite()).map(|v| v.floor() as u32)
}

/// The name of an attribute value, with its unit.
fn value_name(id: &str, kind: AttributeKind) -> String {
    match kind {
        AttributeKind::Number => id.to_string(),
        AttributeKind::Cm => format!("{id} cm"),
        AttributeKind::Litre => format!("{id} l"),
        AttributeKind::Kg => format!("{id} kg"),
        AttributeKind::Choice => capital(id),
    }
}

/// "Up to 5 cm", "5 to 10 cm", "Over 200 cm".
fn class_name(classes: &[Option<u32>], class: usize) -> String {
    let cm = |mm: u32| (f64::from(mm) / 10.0).to_string();
    let from = class.checked_sub(1).and_then(|i| classes[i]);
    match (from, classes[class]) {
        (None, Some(to)) => format!("Up to {} cm", cm(to)),
        (Some(from), Some(to)) => format!("{} to {} cm", cm(from), cm(to)),
        (Some(from), None) => format!("Over {} cm", cm(from)),
        (None, None) => "Any size".into(),
    }
}

impl Index {
    /// Read the whole catalogue once.
    pub fn new(catalog: &Catalog) -> Self {
        let size = catalog.products.len();
        let column = |f: &dyn Fn(usize) -> Option<u32>| Column::new((0..size).map(f).collect());
        let products = &catalog.products;
        let mut index = Self {
            size,
            department: Values::default(),
            category: Values::default(),
            size_class: Values::default(),
            colour: Values::default(),
            colour_word: Values::default(),
            maker: Values::default(),
            material: Values::default(),
            attributes: Vec::new(),
            sale: Bits::none(size),
            in_stock: Bits::none(size),
            is_new: Bits::none(size),
            turns: Bits::none(size),
            price: column(&|i| Some(products[i].cheapest().price)),
            width: column(&|i| Some(products[i].size.w)),
            depth: column(&|i| Some(products[i].size.d)),
            height: column(&|i| Some(products[i].size.h)),
            longest: column(&|i| Some(products[i].longest())),
            rating: column(&|_| None),
        };
        let classes = &catalog.store.size_classes;
        for (i, p) in (0u32..).zip(products) {
            let category = &catalog.categories[p.category];
            let department = &catalog.departments[category.department];
            index.department.add(&department.id, size, i).name = department.name.clone();
            index.category.add(&category.id, size, i).name = category.name.clone();
            let class = catalog.size_class(p.longest());
            if !classes.is_empty() {
                index.size_class.add(&class.to_string(), size, i).name =
                    class_name(classes, class as usize - 1);
            }
            index.maker.add(&p.maker, size, i);
            for m in &p.materials {
                index.material.add(m, size, i);
            }
            for c in &p.colours {
                let family = index.colour.add(&c.family, size, i);
                // The plainest colour stands for its family.
                if family.swatch.is_none() || c.name.eq_ignore_ascii_case(&c.family) {
                    family.swatch = Some(c.swatch.clone());
                }
                for w in text::words(&c.name) {
                    index.colour_word.add(&w, size, i);
                }
            }
            index.is_new.set(i, p.is_new);
            let flat = p.size.d < FLAT && department.id == "decor" || category.id == "wall-lights";
            index.turns.set(i, !flat);
            index.price_changed(catalog, i);
            index.stock_changed(catalog, i);
            index.rating_changed(catalog, i);
        }
        let place = |v: &Value| catalog.categories.iter().position(|c| c.id == v.id);
        index.category.sort(&|a, b| place(a).cmp(&place(b)));
        let class = |v: &Value| v.id.parse::<u32>().ok();
        index.size_class.sort(&|a, b| class(a).cmp(&class(b)));
        index.colour.sort_by_use();
        index.maker.sort(&|a, b| a.name.cmp(&b.name));
        index.material.sort(&|a, b| a.name.cmp(&b.name));
        for a in &catalog.attributes {
            let mut values = Values::default();
            let whole = |i: usize| products[i].attributes.get(&a.id)?.whole(a.kind);
            for (i, p) in (0u32..).zip(products) {
                if let Some(v) = p.attributes.get(&a.id) {
                    let id = v.text();
                    values.add(&id, size, i).name = value_name(&id, a.kind);
                }
            }
            if a.kind == AttributeKind::Choice {
                values.sort_by_use();
            } else {
                let number = |v: &Value| v.id.parse::<f64>().map_or(0, |n| (n * 1000.0) as u64);
                values.sort(&|a, b| number(a).cmp(&number(b)));
            }
            index.attributes.push(AttributeIndex {
                values,
                column: (a.kind != AttributeKind::Choice).then(|| column(&whole)),
            });
        }
        index
    }

    /// Follow a new price.
    pub fn price_changed(&mut self, catalog: &Catalog, product: u32) {
        let cheapest = catalog.products[product as usize].cheapest();
        self.price.set(product, Some(cheapest.price));
        self.sale.set(product, cheapest.was.is_some());
    }

    /// Follow a new stock.
    pub fn stock_changed(&mut self, catalog: &Catalog, product: u32) {
        let mut variants = catalog.products[product as usize].variants();
        let some = variants.any(|v| catalog.variants[v as usize].stock > 0);
        self.in_stock.set(product, some);
    }

    /// Follow a new review.
    pub fn rating_changed(&mut self, catalog: &Catalog, product: u32) {
        let rating = catalog.products[product as usize].rating10();
        self.rating.set(product, Some(rating).filter(|&r| r > 0));
    }

    /// The products that go into a space.
    pub fn fits(&self, space: &Space) -> Bits {
        let up_to = |column: &Column, side: Option<u32>| match side {
            Some(end) => column.between((0, end)),
            None => Bits::all(self.size),
        };
        let (w, d) = (side(space.w), side(space.d));
        let mut straight = up_to(&self.width, w);
        straight.and(&up_to(&self.depth, d));
        let mut turned = up_to(&self.width, d);
        turned.and(&up_to(&self.depth, w));
        turned.and(&self.turns);
        straight.or(&turned);
        straight.and(&up_to(&self.height, side(space.h)));
        straight
    }

    /// How much of the limited sides a product fills, from 0 to 1, in its best
    /// position. 0 when it does not fit.
    pub fn fill(&self, product: u32, space: &Space) -> f64 {
        let share = |size: Option<u32>, end: Option<u32>| match (size, end) {
            (Some(size), Some(end)) if size > end => 0.0,
            (Some(size), Some(end)) => f64::from(size) / f64::from(end.max(1)),
            _ => 1.0,
        };
        let (w, d) = (side(space.w), side(space.d));
        let (pw, pd) = (self.width.get(product), self.depth.get(product));
        let mut best = share(pw, w) * share(pd, d);
        if self.turns.has(product) {
            best = best.max(share(pw, d) * share(pd, w));
        }
        best * share(self.height.get(product), side(space.h))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        #[test]
        fn a_column_matches_a_plain_list(
            start in prop::collection::vec(prop::option::of(0u32..300), 1..90),
            changes in prop::collection::vec((0u32..90, prop::option::of(0u32..300)), 0..40),
            keep in prop::collection::vec(any::<bool>(), 90),
            (a, b) in (0u32..300, 0u32..300),
            whole in any::<bool>(),
        ) {
            let mut plain = start.clone();
            let mut column = Column::new(start);
            for (i, v) in changes {
                column.set(i, v);
                if let Some(slot) = plain.get_mut(i as usize) { *slot = v; }
            }
            let got: Vec<u32> = column.between((a, b)).iter().collect();
            let want: Vec<u32> = (0..plain.len())
                .filter(|&i| plain[i].is_some_and(|v| a <= v && v <= b))
                .map(|i| i as u32)
                .collect();
            prop_assert_eq!(got, want);

            let mut within = Bits::none(plain.len());
            for (i, k) in keep.iter().enumerate() { within.set(i as u32, whole || *k); }
            let values: Vec<u32> = (0..plain.len()).filter(|&i| within.has(i as u32)).filter_map(|i| plain[i]).collect();
            let spread = column.spread(&within);
            match (values.iter().min(), values.iter().max()) {
                (Some(&min), Some(&max)) => {
                    let mut bars = vec![0; 16];
                    for v in values {
                        let step = if max == min { 0.0 } else { f64::from(v - min) * 16.0 / f64::from(max - min) };
                        bars[(step as usize).min(15)] += 1;
                    }
                    prop_assert_eq!(spread, Some(Spread { min, max, bars }));
                }
                _ => prop_assert_eq!(spread, None),
            }
        }
    }

    #[test]
    fn range_ends() {
        let r = |from, to| ends(Some(Range { from, to }));
        assert_eq!(r(None, None), None);
        assert_eq!(r(Some(1.5), None), Some((2, u32::MAX)));
        assert_eq!(r(Some(-4.0), Some(9.9)), Some((0, 9)));
        assert_eq!(r(Some(9.0), Some(3.0)), Some((3, 9)));
        assert_eq!(r(Some(f64::NAN), Some(f64::INFINITY)), None);
    }
}
