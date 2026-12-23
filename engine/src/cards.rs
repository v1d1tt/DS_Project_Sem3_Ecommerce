//! From a product to the card that a list shows.

use crate::catalog::{Catalog, Colour, Product};
use crate::engine::Engine;
use crate::types::{Card, CardColour, Choice, Stock};

impl Catalog {
    /// "in", "low" or "out" for a number of units.
    fn level(&self, units: u32) -> Stock {
        match units {
            0 => Stock::Out,
            n if n <= self.store.low_stock => Stock::Low,
            _ => Stock::In,
        }
    }

    /// The best stock level among some variants: a product is only "low" when no
    /// size and colour has plenty.
    fn best_level(&self, variants: std::ops::Range<u32>) -> Stock {
        let most = variants.map(|v| self.variants[v as usize].stock).max();
        self.level(most.unwrap_or(0))
    }

    /// The card of a product. `wanted` says which colours the shopper asked for;
    /// the first one of them in stock is shown first.
    pub fn card(&self, product: u32, wanted: &dyn Fn(&Colour) -> bool) -> Card {
        let p: &Product = &self.products[product as usize];
        let category = &self.categories[p.category];
        let cheapest = p.cheapest();
        let colours: Vec<CardColour> = p
            .colours
            .iter()
            .enumerate()
            .map(|(i, c)| CardColour {
                id: c.id.clone(),
                name: c.name.clone(),
                family: c.family.clone(),
                swatch: c.swatch.clone(),
                photo: c.photo.clone(),
                scene: c.scene.clone(),
                stock: self.best_level(p.variants_of(i)),
            })
            .collect();
        let rank = |i: &usize| (!wanted(&p.colours[*i]), colours[*i].stock == Stock::Out);
        let colour = (0..colours.len()).min_by_key(rank).unwrap_or(0) as u32;
        Card {
            item: p.item,
            slug: p.slug.clone(),
            name: p.name.clone(),
            maker: p.maker.clone(),
            department: self.departments[category.department].id.clone(),
            category: category.id.clone(),
            price: cheapest.price,
            was: cheapest.was,
            price_from: p.sizes.iter().any(|s| s.price != cheapest.price),
            size: p.size,
            size_class: self.size_class(p.longest()),
            colours,
            colour,
            sizes: if p.sizes[0].label.is_some() {
                p.sizes.len() as u32
            } else {
                0
            },
            rating: f64::from(p.rating10()) / 10.0,
            reviews: p.reviews(),
            stock: self.best_level(p.variants()),
            is_new: p.is_new,
            has_3d: p.colours.iter().any(|c| c.model),
        }
    }
}

impl Engine {
    /// Every colour and size of a product, with its price and what is left of it.
    pub fn choices(&self, item: u32) -> Result<Vec<Choice>, String> {
        let place = self.catalog.product(item);
        let place = place.ok_or("This product is not in the store.")?;
        let p = &self.catalog.products[place as usize];
        let variants = &self.catalog.variants[p.variants().start as usize..];
        let mine = variants.iter().take(p.variants().len());
        Ok(mine
            .map(|v| {
                let size = &p.sizes[v.size];
                Choice {
                    sku: v.sku.clone(),
                    colour: p.colours[v.colour].id.clone(),
                    size: size.label.as_ref().map(|(id, _)| id.clone()),
                    price: size.price,
                    was: size.was,
                    left: v.stock,
                }
            })
            .collect())
    }
}
