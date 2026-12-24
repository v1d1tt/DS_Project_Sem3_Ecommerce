//! From the basket to money: lines, discount, delivery and the total.
//!
//! All sums are whole cents in u64. A price is at most ten million dollars and a
//! line has at most a thousand units, so no sum can overflow.

use crate::basket::{Basket, Change, Item};
use crate::catalog::{Catalog, Delivery, PromoKind, PromoRule, longest};
use crate::types::{Cart, DeliveryChoice, Line, Promo};

/// "$12.50".
pub fn dollars(cents: u64) -> String {
    format!("${}.{:02}", cents / 100, cents % 100)
}

/// What a code gives for a cart.
struct Discount {
    promo: Option<Promo>,
    problem: Option<String>,
    /// The way of delivery that the code makes free.
    free: Option<String>,
}

impl Catalog {
    /// The most units of a variant that one cart can have now.
    pub fn most(&self, variant: u32) -> u32 {
        let stock = self.variants[variant as usize].stock;
        stock.min(self.store.max_per_line)
    }

    /// The name of the product of a variant.
    pub fn name_of(&self, variant: u32) -> &str {
        let product = self.variants[variant as usize].product;
        &self.products[product as usize].name
    }

    /// Why a shopper gets less than the number they asked for.
    pub fn limit_notice(&self, variant: u32) -> String {
        let (name, stock) = (self.name_of(variant), self.variants[variant as usize].stock);
        match stock {
            0 => format!("{name} is sold out."),
            n if n <= self.store.max_per_line => format!("Only {n} left of {name}."),
            _ => format!("You can buy at most {} of {name}.", self.store.max_per_line),
        }
    }

    /// A line of the cart with today's price.
    pub fn line(&self, variant: u32, wish: u32) -> Line {
        let v = &self.variants[variant as usize];
        let p = &self.products[v.product as usize];
        let (colour, size) = (&p.colours[v.colour], &p.sizes[v.size]);
        let category = &self.categories[p.category];
        let max = self.most(variant);
        let qty = wish.min(max);
        let side = longest(&size.size);
        let large = self.store.large;
        Line {
            sku: v.sku.clone(),
            item: p.item,
            slug: p.slug.clone(),
            name: p.name.clone(),
            maker: p.maker.clone(),
            department: self.departments[category.department].id.clone(),
            category: category.id.clone(),
            colour: colour.id.clone(),
            colour_name: colour.name.clone(),
            swatch: colour.swatch.clone(),
            size_name: size.label.as_ref().map(|(_, name)| name.clone()),
            photo: colour.photo.clone(),
            size: size.size,
            size_class: self.size_class(side),
            price: size.price,
            was: size.was,
            qty,
            max,
            total: u64::from(size.price) * u64::from(qty),
            stock: v.stock,
            large: side > large.side || size.size.g.is_some_and(|g| g > large.g),
        }
    }

    fn lines(&self, items: &[Item]) -> Vec<Line> {
        let known = items
            .iter()
            .filter_map(|i| Some((self.variant(&i.sku)?, i.qty)));
        known.map(|(v, qty)| self.line(v, qty)).collect()
    }

    /// The ways to deliver these things: large things have their own.
    pub fn deliveries(&self, large: bool) -> impl Iterator<Item = &Delivery> {
        self.store.delivery.iter().filter(move |d| d.large == large)
    }

    /// The rule of a code, in any case of letters.
    pub fn promo(&self, code: &str) -> Option<&PromoRule> {
        let mut rules = self.store.promos.iter();
        rules.find(|r| r.code.eq_ignore_ascii_case(code))
    }

    /// The cart as the shopper sees it. `ordered`: the visitor has an order.
    pub fn cart(&self, basket: &Basket, ordered: bool) -> Cart {
        let label = |top: Option<&Change>| top.map(|c| c.label.clone());
        let (promo, delivery) = (basket.promo.as_deref(), basket.delivery.as_deref());
        let mut cart = self.bill(self.lines(&basket.cart), promo, delivery, ordered);
        cart.later = self.lines(&basket.later);
        cart.undo = label(basket.history.done().peek());
        cart.redo = label(basket.history.undone().peek());
        for item in &basket.cart {
            let Some(v) = self.variant(&item.sku) else {
                continue;
            };
            if item.qty > self.most(v) {
                cart.notices.push(self.limit_notice(v));
            }
        }
        cart
    }

    /// All sums for these lines.
    pub fn bill(
        &self,
        lines: Vec<Line>,
        promo: Option<&str>,
        delivery: Option<&str>,
        ordered: bool,
    ) -> Cart {
        // Sold out things stay on the page but take no part in the sums.
        let sold = || lines.iter().filter(|l| l.qty > 0);
        let sum = |f: &dyn Fn(&Line) -> u64| sold().map(|l| f(l) * u64::from(l.qty)).sum::<u64>();
        let list_total = sum(&|l| u64::from(l.was.unwrap_or(l.price)));
        let subtotal = sum(&|l| u64::from(l.price));
        let g = sum(&|l| u64::from(l.size.g.unwrap_or(0)));
        let count = sold().map(|l| l.qty).sum();
        let large = sold().any(|l| l.large);

        let options: Vec<&Delivery> = self.deliveries(large).collect();
        let chosen = options.iter().find(|d| Some(d.id.as_str()) == delivery);
        let chosen = chosen.or(options.first()).copied();
        let discount = self.discount(promo, subtotal, chosen, large, ordered);
        let after = subtotal - discount.promo.as_ref().map_or(0, |p| p.amount);
        // Before the code, or a code could make a cart dearer.
        let is_free = |d: &Delivery| {
            d.free_from.is_some_and(|from| subtotal >= u64::from(from))
                || discount.free.as_ref() == Some(&d.id)
        };
        let to_pay = chosen.filter(|d| count > 0 && !is_free(d));
        let delivery_price = to_pay.map_or(0, |d| d.price);
        let to_free = to_pay.and_then(|d| Some(u64::from(d.free_from?) - subtotal));
        let delivery = options.iter().map(|d| DeliveryChoice {
            id: d.id.clone(),
            name: d.name.clone(),
            days: d.days,
            price: d.price,
            free: is_free(d),
            on: chosen.is_some_and(|c| c.id == d.id),
        });
        Cart {
            count,
            list_total,
            subtotal,
            delivery: delivery.collect(),
            delivery_price,
            to_free,
            total: after + u64::from(delivery_price),
            g,
            large,
            undo: None,
            redo: None,
            notices: Vec::new(),
            promo: discount.promo,
            promo_problem: discount.problem,
            later: Vec::new(),
            lines,
        }
    }

    fn discount(
        &self,
        code: Option<&str>,
        subtotal: u64,
        chosen: Option<&Delivery>,
        large: bool,
        ordered: bool,
    ) -> Discount {
        let Some(rule) = code.and_then(|c| self.promo(c)) else {
            return Discount {
                promo: None,
                problem: None,
                free: None,
            };
        };
        let code = &rule.code;
        let from = u64::from(rule.from);
        // A delivery code is for the normal way to deliver.
        let normal = self.deliveries(false).next();
        let mut free = None;
        let mut amount = 0;
        let problem = if rule.first_order && ordered {
            Some(format!("{code} is only for a first order."))
        } else if subtotal < from {
            let more = dollars(from - subtotal);
            Some(format!("Add {more} more to use {code}."))
        } else {
            match rule.kind {
                PromoKind::Percent => {
                    let percent = u64::from(rule.value.min(100));
                    amount = (subtotal * percent + 50) / 100;
                    None
                }
                PromoKind::Amount => {
                    amount = subtotal.min(u64::from(rule.value));
                    None
                }
                PromoKind::Delivery if large => {
                    Some(format!("{code} does not work with large things."))
                }
                PromoKind::Delivery => {
                    free = normal.map(|d| d.id.clone());
                    normal
                        .filter(|d| chosen.is_some_and(|c| c.id != d.id))
                        .map(|d| format!("Choose {} delivery to use {code}.", d.name))
                }
            }
        };
        Discount {
            promo: Some(Promo {
                code: code.clone(),
                text: rule.text.clone(),
                amount,
            }),
            problem,
            free,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_money() {
        assert_eq!(dollars(1250), "$12.50");
        assert_eq!(dollars(5), "$0.05");
        assert_eq!(dollars(0), "$0.00");
    }
}
