//! Products beside a product: what others bought with it, and what is like it.

use crate::catalog::Product;
use crate::engine::Engine;
use crate::topk::top_k;
use crate::types::Related;

/// Two orders make a habit, one is chance.
const LEAST_SHARED: u32 = 2;
const MOST_TOGETHER: usize = 8;
const MOST_SIMILAR: usize = 12;
/// More than all closeness points together, so the same category always wins.
const SAME_CATEGORY: u32 = 10_000;

/// 0 to `points`: how close two numbers are.
fn near(a: u32, b: u32, points: u32) -> u32 {
    let (low, high) = (u64::from(a.min(b)), u64::from(a.max(b)).max(1));
    (low * u64::from(points) / high) as u32
}

/// 0 to `points`: how much two lists share.
fn shared<'a>(
    mut a: impl Iterator<Item = &'a String>,
    mut b: impl Iterator<Item = &'a String>,
    points: u32,
) -> u32 {
    let once = |list: &mut dyn Iterator<Item = &'a String>| {
        let mut out: Vec<&String> = Vec::new();
        for value in list {
            if !out.contains(&value) {
                out.push(value);
            }
        }
        out
    };
    let (a, b) = (once(&mut a), once(&mut b));
    let both = a.iter().filter(|v| b.contains(v)).count();
    let all = (a.len() + b.len() - both).max(1);
    both as u32 * points / all as u32
}

/// How alike two products are.
fn closeness(a: &Product, b: &Product) -> u32 {
    let families = |p: &'_ Product| {
        p.colours
            .iter()
            .map(|c| c.family.clone())
            .collect::<Vec<_>>()
    };
    let (fa, fb) = (families(a), families(b));
    let category = if a.category == b.category {
        SAME_CATEGORY
    } else {
        0
    };
    category
        + near(a.longest(), b.longest(), 300)
        + near(a.cheapest().price, b.cheapest().price, 300)
        + shared(a.materials.iter(), b.materials.iter(), 200)
        + shared(fa.iter(), fb.iter(), 100)
        + if a.maker == b.maker { 100 } else { 0 }
}

impl Engine {
    /// Products bought together with this one and products like it. After the
    /// same category comes the rest of the department.
    pub fn related(&self, item: u32) -> Result<Related, String> {
        let here = self
            .catalog
            .product(item)
            .ok_or("This product is not in the store.")?;
        let p = &self.catalog.products[here as usize];
        let together = self.together.neighbours(here, LEAST_SHARED, MOST_TOGETHER);
        let department = &self.catalog.departments[self.catalog.categories[p.category].department];
        let others = self.index.department.get(&department.id);
        let scored = others
            .into_iter()
            .flat_map(|bits| bits.iter())
            .filter(|&o| o != here)
            .map(|o| (closeness(p, &self.catalog.products[o as usize]), o));
        Ok(Related {
            together: together.iter().map(|&(o, _)| self.card(o)).collect(),
            similar: top_k(scored, MOST_SIMILAR)
                .iter()
                .map(|&(_, o)| self.card(o))
                .collect(),
        })
    }
}
