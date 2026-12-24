//! The catalogue: reads the JSON file and turns it into numbered products.
//!
//! Inside the engine a product is its place in the list, and the list is sorted
//! by item number. So "ties by item number" is simply "lower place first", and a
//! set of products fits in a set of bits. A variant is one colour in one size:
//! the thing that has a SKU and a stock.

use crate::order::sort_by;
use crate::types::{Photo, Size};
use serde::Deserialize;
use std::collections::{BTreeMap, HashMap};

/// The highest price the store accepts, in cents. It keeps every sum far away
/// from the largest number a page can hold.
pub const MAX_PRICE: u32 = 1_000_000_000;

/// The most people for one number of stars, for the sums.
const MOST_RATINGS: u32 = 1_000_000;

/// The most units in one line, whatever the file says; also for the sums.
pub const MOST_PER_LINE: u32 = 1000;

/// How the store works: stock warnings, delivery, promotions.
#[derive(Debug, Clone, Deserialize)]
pub struct StoreInfo {
    /// This many units or fewer is "low".
    pub low_stock: u32,
    /// The most of one thing in one order.
    pub max_per_line: u32,
    /// Days after delivery in which a return is possible.
    pub returns_days: u32,
    /// What counts as large.
    pub large: Large,
    /// Longest side of size class 1, 2 and so on; the last one has no end.
    pub size_classes: Vec<Option<u32>>,
    /// Ways to deliver, the normal one first.
    #[serde(default)]
    pub delivery: Vec<Delivery>,
    /// Discount codes.
    #[serde(default)]
    pub promos: Vec<PromoRule>,
}

/// What needs two people: heavy things, and long and wide things that are not light.
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct Large {
    /// Over this weight in grams a thing is large at any size.
    pub g: u32,
    /// Longest side in mm.
    pub side: u32,
    /// Middle side in mm. A long lamp or a rolled mat stays under it.
    pub middle: u32,
    /// A long and wide thing is large from this weight in grams.
    pub side_g: u32,
    /// Shortest side in mm, for a thing without a weight. A rug or a sheet stays under it.
    pub thick: u32,
}

impl Large {
    pub fn holds(&self, size: &Size) -> bool {
        let mut sides = [size.w, size.d, size.h];
        sides.sort_unstable();
        let [short, middle, long] = sides;
        let wide = long > self.side && middle > self.middle;
        match size.g {
            Some(g) => g > self.g || (wide && g >= self.side_g),
            None => wide && short > self.thick,
        }
    }
}

/// One way to deliver.
#[derive(Debug, Clone, Deserialize)]
pub struct Delivery {
    pub id: String,
    pub name: String,
    /// Working days, first and last.
    pub days: [u32; 2],
    pub price: u32,
    /// Free from this subtotal.
    pub free_from: Option<u32>,
    /// Only for large things, and the only one for them.
    pub large: bool,
}

/// What a discount code does.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PromoKind {
    Percent,
    Amount,
    Delivery,
}

/// One discount code.
#[derive(Debug, Clone, Deserialize)]
pub struct PromoRule {
    pub code: String,
    pub text: String,
    pub kind: PromoKind,
    pub value: u32,
    /// Needs this subtotal.
    pub from: u32,
    pub first_order: bool,
}

/// What the values of an attribute are.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AttributeKind {
    Number,
    Cm,
    Litre,
    Kg,
    #[serde(other)]
    Choice,
}

/// A property that only some categories have, such as seats.
#[derive(Debug, Clone, Deserialize)]
pub struct Attribute {
    pub id: String,
    pub name: String,
    pub kind: AttributeKind,
}

/// The value of an attribute as the file gives it.
#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum AttributeValue {
    Number(f64),
    Text(String),
}

impl AttributeValue {
    /// The value as text: `3`, `48.8`, `round`.
    pub fn text(&self) -> String {
        match self {
            Self::Number(n) => n.to_string(),
            Self::Text(t) => t.clone(),
        }
    }

    /// The value in whole mm, ml or grams, or the plain number.
    pub fn whole(&self, kind: AttributeKind) -> Option<u32> {
        let factor = match kind {
            AttributeKind::Choice => return None,
            AttributeKind::Number => 1.0,
            AttributeKind::Cm => 10.0,
            AttributeKind::Litre | AttributeKind::Kg => 1000.0,
        };
        match self {
            // `as` stops at the ends of u32, so no value can go wrong here.
            Self::Number(n) => Some((n * factor).round() as u32),
            Self::Text(_) => None,
        }
    }
}

#[derive(Debug, Deserialize)]
struct RawDepartment {
    id: String,
    name: String,
    categories: Vec<RawCategory>,
}

#[derive(Debug, Deserialize)]
struct RawCategory {
    id: String,
    name: String,
    #[serde(default)]
    attributes: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct RawSize {
    id: String,
    name: String,
    w: u32,
    d: u32,
    h: u32,
    g: Option<u32>,
    price: u32,
}

#[derive(Debug, Deserialize)]
struct RawColour {
    id: String,
    name: String,
    family: String,
    swatch: String,
    stock: Vec<u32>,
    photo: Photo,
    scene: Option<Photo>,
    #[serde(default)]
    model: bool,
}

fn yes() -> bool {
    true
}

#[derive(Debug, Deserialize)]
struct RawProduct {
    item: u32,
    slug: String,
    name: String,
    maker: String,
    department: String,
    category: String,
    price: u32,
    was: Option<u32>,
    #[serde(default)]
    added: String,
    #[serde(default)]
    is_new: bool,
    #[serde(default)]
    summary: String,
    size: Size,
    #[serde(default = "yes")]
    turns: bool,
    #[serde(default)]
    materials: Vec<String>,
    #[serde(default)]
    attributes: BTreeMap<String, AttributeValue>,
    #[serde(default)]
    keywords: Vec<String>,
    #[serde(default)]
    ratings: [u32; 5],
    #[serde(default)]
    sizes: Vec<RawSize>,
    colours: Vec<RawColour>,
}

#[derive(Debug, Deserialize)]
struct RawCatalog {
    store: StoreInfo,
    #[serde(default)]
    attributes: Vec<Attribute>,
    departments: Vec<RawDepartment>,
    #[serde(default)]
    synonyms: Vec<Vec<String>>,
    products: Vec<RawProduct>,
    #[serde(default)]
    orders: Vec<Vec<u32>>,
}

/// A part of the store.
#[derive(Debug, Clone)]
pub struct Department {
    pub id: String,
    pub name: String,
}

/// A kind of product.
#[derive(Debug, Clone)]
pub struct Category {
    pub id: String,
    pub name: String,
    /// Place of its department in the list.
    pub department: usize,
    /// Ids of the attributes that matter here.
    pub attributes: Vec<String>,
}

/// One size choice with its price.
#[derive(Debug, Clone)]
pub struct SizeChoice {
    /// Id and name; none for a product with one size only.
    pub label: Option<(String, String)>,
    pub size: Size,
    pub price: u32,
    /// The price before the offer, only when it is higher than the price.
    pub was: Option<u32>,
}

/// One colour of a product.
#[derive(Debug, Clone)]
pub struct Colour {
    pub id: String,
    pub name: String,
    pub family: String,
    pub swatch: String,
    pub photo: Photo,
    pub scene: Option<Photo>,
    pub model: bool,
}

/// A product.
#[derive(Debug, Clone)]
pub struct Product {
    pub item: u32,
    pub slug: String,
    pub name: String,
    pub maker: String,
    /// Place of its category in the list.
    pub category: usize,
    /// Days since 1970.
    pub added: u32,
    pub is_new: bool,
    pub summary: String,
    /// The main size: this one is filtered and shown in lists.
    pub size: Size,
    /// It may stand sideways in a space. False for things that hang on a wall.
    pub turns: bool,
    pub materials: Vec<String>,
    pub attributes: BTreeMap<String, AttributeValue>,
    pub keywords: Vec<String>,
    /// How many people gave 1, 2, 3, 4 and 5 stars, this visitor included.
    pub ratings: [u32; 5],
    /// At least one.
    pub sizes: Vec<SizeChoice>,
    /// At least one.
    pub colours: Vec<Colour>,
    /// The number of its first variant. Variants are numbered colour by colour.
    pub first_variant: u32,
}

impl Product {
    /// The cheapest size: its price is the price of the product.
    pub fn cheapest(&self) -> &SizeChoice {
        // There is always at least one size, so index 0 exists.
        let first = &self.sizes[0];
        self.sizes
            .iter()
            .fold(first, |a, b| if b.price < a.price { b } else { a })
    }

    /// Longest side in mm.
    pub fn longest(&self) -> u32 {
        longest(&self.size)
    }

    /// How many people gave stars.
    pub fn reviews(&self) -> u32 {
        self.ratings.iter().sum()
    }

    /// Average rating times ten, rounded: 47 is shown as 4.7.
    pub fn rating10(&self) -> u32 {
        let n = self.reviews();
        let sum: u32 = (1..).zip(self.ratings).map(|(stars, n)| stars * n).sum();
        if n == 0 { 0 } else { (sum * 20 + n) / (2 * n) }
    }

    /// The numbers of all its variants.
    pub fn variants(&self) -> std::ops::Range<u32> {
        let many = (self.colours.len() * self.sizes.len()) as u32;
        self.first_variant..self.first_variant + many
    }

    /// The variants of one colour.
    pub fn variants_of(&self, colour: usize) -> std::ops::Range<u32> {
        let sizes = self.sizes.len() as u32;
        let first = self.first_variant + colour as u32 * sizes;
        first..first + sizes
    }
}

/// Longest side in mm.
pub fn longest(size: &Size) -> u32 {
    size.w.max(size.d).max(size.h)
}

/// One colour in one size.
#[derive(Debug, Clone)]
pub struct Variant {
    pub sku: String,
    /// Place of the product.
    pub product: u32,
    pub colour: usize,
    pub size: usize,
    /// Units left.
    pub stock: u32,
}

/// An old order: how many days ago, and the products in it.
#[derive(Debug, Clone)]
pub struct PastOrder {
    pub ago: u32,
    pub products: Vec<u32>,
}

/// The whole store as data.
#[derive(Debug, Clone)]
pub struct Catalog {
    pub store: StoreInfo,
    pub attributes: Vec<Attribute>,
    pub departments: Vec<Department>,
    pub categories: Vec<Category>,
    /// Groups of words that mean the same.
    pub synonyms: Vec<Vec<String>>,
    /// Sorted by item number.
    pub products: Vec<Product>,
    pub variants: Vec<Variant>,
    /// Oldest first.
    pub past: Vec<PastOrder>,
    by_sku: HashMap<String, u32>,
}

/// Days since 1970 of a date like `2025-12-29`; 0 when it is not a date.
fn day_number(date: &str) -> u32 {
    let mut parts = date.split('-').map(|p| p.parse::<i64>().unwrap_or(0));
    let (y, m, d) = (parts.next(), parts.next(), parts.next());
    match (y, m, d) {
        (Some(y @ 1970..=9999), Some(m @ 1..=12), Some(d @ 1..=31)) => {
            // Count from 1 March, so the leap day is the last day of a year.
            let y = if m <= 2 { y - 1 } else { y };
            let month = (m + 9) % 12;
            let day = y * 365 + y / 4 - y / 100 + y / 400 + (month * 153 + 2) / 5 + d - 1;
            (day - 719_468).max(0) as u32
        }
        _ => 0,
    }
}

/// The old price of one size. The file gives one old price, for one size; the
/// other sizes get the same share off, in whole dollars, so that a small rug does
/// not show the old price of the large one.
fn old_price(price: u32, offer: Option<(u32, u32)>) -> Option<u32> {
    let (new, old) = offer?;
    let was = if price == new || new == 0 {
        u64::from(old)
    } else {
        let exact = u64::from(price) * u64::from(old) / u64::from(new);
        (exact + 50) / 100 * 100
    };
    (was > u64::from(price)).then_some(was.min(u64::from(u32::MAX)) as u32)
}

impl Catalog {
    /// Read the catalogue file.
    pub fn from_json(json: &str) -> Result<Self, String> {
        let mut raw: RawCatalog = serde_json::from_str(json)
            .map_err(|e| format!("The catalogue cannot be read: {e}."))?;
        raw.store.max_per_line = raw.store.max_per_line.clamp(1, MOST_PER_LINE);
        let mut departments = Vec::new();
        let mut categories = Vec::new();
        for d in raw.departments {
            for c in d.categories {
                categories.push(Category {
                    id: c.id,
                    name: c.name,
                    department: departments.len(),
                    attributes: c.attributes,
                });
            }
            departments.push(Department {
                id: d.id,
                name: d.name,
            });
        }
        let category_of: HashMap<(&str, &str), usize> = categories
            .iter()
            .enumerate()
            .map(|(i, c)| ((departments[c.department].id.as_str(), c.id.as_str()), i))
            .collect();

        // Old orders name products by their place in the file.
        let mut order: Vec<usize> = (0..raw.products.len()).collect();
        sort_by(&mut order, &|&a, &b| {
            raw.products[a].item.cmp(&raw.products[b].item)
        });
        let mut place = vec![0u32; order.len()];
        for (new, &old) in order.iter().enumerate() {
            place[old] = new as u32;
        }
        let mut file: Vec<Option<RawProduct>> = raw.products.into_iter().map(Some).collect();

        let mut products: Vec<Product> = Vec::with_capacity(file.len());
        let mut variants = Vec::new();
        for r in order.into_iter().filter_map(|i| file[i].take()) {
            let item = r.item;
            if products.last().is_some_and(|p| p.item == item) {
                return Err(format!("The catalogue has product {item} two times."));
            }
            let category = *category_of
                .get(&(r.department.as_str(), r.category.as_str()))
                .ok_or_else(|| format!("Product {item} has an unknown category."))?;
            if r.colours.is_empty() {
                return Err(format!("Product {item} has no colour."));
            }
            let offer = r.was.map(|was| (r.price, was));
            let mut sizes: Vec<SizeChoice> = r
                .sizes
                .into_iter()
                .map(|s| SizeChoice {
                    label: Some((s.id, s.name)),
                    size: Size {
                        w: s.w,
                        d: s.d,
                        h: s.h,
                        g: s.g,
                    },
                    price: s.price,
                    was: old_price(s.price, offer),
                })
                .collect();
            if sizes.is_empty() {
                sizes.push(SizeChoice {
                    label: None,
                    size: r.size,
                    price: r.price,
                    was: old_price(r.price, offer),
                });
            }
            if sizes.iter().any(|s| s.price > MAX_PRICE) {
                return Err(format!("Product {item} has a price that is too high."));
            }
            let first_variant = variants.len() as u32;
            for (c, colour) in r.colours.iter().enumerate() {
                for (s, size) in sizes.iter().enumerate() {
                    let tail = size.label.as_ref().map(|(id, _)| format!("-{id}"));
                    variants.push(Variant {
                        sku: format!("{item}-{}{}", colour.id, tail.unwrap_or_default()),
                        product: products.len() as u32,
                        colour: c,
                        size: s,
                        stock: colour.stock.get(s).copied().unwrap_or(0),
                    });
                }
            }
            products.push(Product {
                item,
                slug: r.slug,
                name: r.name,
                maker: r.maker,
                category,
                added: day_number(&r.added),
                is_new: r.is_new,
                summary: r.summary,
                size: r.size,
                turns: r.turns,
                materials: r.materials,
                attributes: r.attributes,
                keywords: r.keywords,
                ratings: r.ratings.map(|n| n.min(MOST_RATINGS)),
                sizes,
                colours: r
                    .colours
                    .into_iter()
                    .map(|c| Colour {
                        id: c.id,
                        name: c.name,
                        family: c.family,
                        swatch: c.swatch,
                        photo: c.photo,
                        scene: c.scene,
                        model: c.model,
                    })
                    .collect(),
                first_variant,
            });
        }
        if products.is_empty() {
            return Err("The catalogue has no products.".into());
        }
        let past = raw
            .orders
            .into_iter()
            .filter_map(|o| {
                let (&ago, items) = o.split_first()?;
                let products = items.iter().filter_map(|&i| place.get(i as usize).copied());
                Some(PastOrder {
                    ago,
                    products: products.collect(),
                })
            })
            .collect();
        let mut by_sku = HashMap::with_capacity(variants.len());
        for (i, v) in variants.iter().enumerate() {
            if by_sku.insert(v.sku.clone(), i as u32).is_some() {
                return Err(format!("The catalogue has {} two times.", v.sku));
            }
        }
        Ok(Self {
            store: raw.store,
            attributes: raw.attributes,
            departments,
            categories,
            synonyms: raw.synonyms,
            products,
            variants,
            past,
            by_sku,
        })
    }

    /// The place of the product with this item number.
    pub fn product(&self, item: u32) -> Option<u32> {
        let found = self.products.binary_search_by_key(&item, |p| p.item);
        found.ok().map(|i| i as u32)
    }

    /// The number of the variant with this SKU.
    pub fn variant(&self, sku: &str) -> Option<u32> {
        self.by_sku.get(sku).copied()
    }

    /// 1 for the smallest things, up to the number of classes.
    pub fn size_class(&self, longest: u32) -> u32 {
        let classes = &self.store.size_classes;
        let at = classes
            .iter()
            .position(|c| c.is_none_or(|end| longest <= end));
        at.unwrap_or(classes.len().saturating_sub(1)) as u32 + 1
    }

    /// Give a product a new price. A product with sizes gets it for the cheapest
    /// size, and the others move by the same amount.
    pub fn set_price(&mut self, product: u32, price: u32, was: Option<u32>) {
        let p = &mut self.products[product as usize];
        let old = p.cheapest().price;
        for s in &mut p.sizes {
            s.price = (s.price - old).saturating_add(price);
            s.was = old_price(s.price, was.map(|was| (price, was)));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_days() {
        assert_eq!(day_number("1970-01-01"), 0);
        assert_eq!(day_number("2000-03-01"), 11_017);
        assert_eq!(day_number("2026-05-27"), 20_600);
        assert_eq!(day_number("soon"), 0);
    }

    #[test]
    fn an_offer_is_the_same_share_for_every_size() {
        assert_eq!(old_price(27_900, Some((27_900, 32_900))), Some(32_900));
        assert_eq!(old_price(9_900, Some((27_900, 32_900))), Some(11_700));
        assert_eq!(old_price(500, Some((500, 400))), None);
        assert_eq!(old_price(500, None), None);
    }
}
