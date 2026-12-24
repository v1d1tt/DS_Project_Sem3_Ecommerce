//! The view of the people who run the store: what to pack, what runs out, what
//! sells.
//!
//! The old orders name products, not colours or sizes. For the desk every old
//! sale gets one of them by a fixed rule, so the same catalogue always gives the
//! same numbers.

use crate::catalog::SizeChoice;
use crate::engine::Engine;
use crate::heap::MinHeap;
use crate::order::sort_by;
use crate::orders::{DAY, FIRST_NUMBER, sane_time};
use crate::topk::top_k;
use crate::types::{
    Address, Desk, DeskCounts, DeskDay, DeskDepartment, LowStock, Order, Step, StepTime, TopProduct,
};

/// Made-up orders, so that the desk has work.
const SAMPLES: usize = 14;
/// The oldest of them are packed already.
const PACKED: usize = 4;
const MINUTE: i64 = 60_000;
/// How far the desk looks back, in days.
const DAYS: u32 = 30;
const MOST_LOW: usize = 80;
/// Two weeks, in days.
const SOON: u32 = 14;
const MOST_TOP: usize = 10;

/// Name, city, state and postcode of people who do not exist.
const PEOPLE: [(&str, &str, &str, &str); 7] = [
    ("Mara Lindqvist", "Portland", "OR", "97205"),
    ("Theo Okafor", "Austin", "TX", "78704"),
    ("Priya Raman", "Madison", "WI", "53703"),
    ("Jonas Weber", "Denver", "CO", "80203"),
    ("Lucia Ferrante", "Providence", "RI", "02906"),
    ("Sam Whitlock", "Asheville", "NC", "28801"),
    ("Noor Haddad", "Ann Arbor", "MI", "48104"),
];

/// The sales of one variant or product.
#[derive(Debug, Clone, Copy, Default)]
struct Sales {
    units: u32,
    revenue: u64,
}

impl Sales {
    fn add(&mut self, units: u32, revenue: u64) {
        self.units = self.units.saturating_add(units);
        self.revenue = self.revenue.saturating_add(revenue);
    }
}

/// How many days the stock lasts when it sells as in the last 30 days.
fn days_left(stock: u32, sold: u32) -> Option<u32> {
    let days = (u64::from(stock) * u64::from(DAYS)).checked_div(u64::from(sold))?;
    Some(u32::try_from(days).unwrap_or(u32::MAX))
}

impl Engine {
    /// Which variant an old order had: always the same one, spread evenly.
    fn past_variant(&self, order: usize, product: u32) -> u32 {
        let variants = self.catalog.products[product as usize].variants();
        let mix = (order as u64 + 1).wrapping_mul(0x9e37_79b9_7f4a_7c15) ^ u64::from(product);
        let mix = mix.wrapping_mul(0xff51_afd7_ed55_8ccd) >> 32;
        variants.start + (mix % u64::from(variants.end - variants.start)) as u32
    }

    /// The size of a variant with the price of the catalogue file: the old orders
    /// were paid before the store manager changed a price.
    fn past_size(&self, variant: u32) -> &SizeChoice {
        let v = &self.catalog.variants[variant as usize];
        let today = &self.catalog.products[v.product as usize].sizes;
        &self.first_sizes.get(&v.product).unwrap_or(today)[v.size]
    }

    /// The made-up orders at this time, from the newest old orders.
    pub(crate) fn samples(&self, now: i64) -> Vec<Order> {
        let past = self.catalog.past.iter().enumerate().rev();
        let newest = past.filter(|(_, o)| !o.products.is_empty()).take(SAMPLES);
        let orders = newest.enumerate().filter_map(|(i, (place, past))| {
            let lines = past.products.iter().map(|&p| {
                // They were sold before the stock was counted.
                let variant = self.past_variant(place, p);
                let mut line = self.catalog.line(variant, 1);
                let size = self.past_size(variant);
                (line.price, line.was) = (size.price, size.was);
                line.qty = 1;
                line.total = u64::from(line.price);
                line
            });
            let express = (i % 5 == 1).then_some("express");
            let cart = self.catalog.bill(lines.collect(), None, express, true);
            let minutes = 23 + 41 * i as i64 + (i * i * 7 % 31) as i64;
            let at = sane_time(now - minutes * MINUTE);
            let mut order = Order::new(FIRST_NUMBER - 1 - i as u32, at, cart)?;
            let (name, city, region, postcode) = PEOPLE[i % PEOPLE.len()];
            let street = ["Alder Street", "Mill Road", "Harbor Lane"][i % 3];
            order.email = format!("{}@example.com", name.to_lowercase().replace(' ', "."));
            order.address = Address {
                name: name.into(),
                line1: format!("{} {street}", 12 + 17 * i),
                line2: String::new(),
                city: city.into(),
                region: region.into(),
                postcode: postcode.into(),
                country: "United States".into(),
            };
            order.sample = true;
            if i >= SAMPLES - PACKED {
                order.steps.push(StepTime {
                    step: Step::Packed,
                    at: at + 20 * MINUTE,
                });
            }
            Some(order)
        });
        orders.collect()
    }

    /// The whole desk at this time.
    pub fn desk(&self, now: i64) -> Desk {
        let now = sane_time(now);
        let own = &self.visitor.orders;
        let mut orders: Vec<Order> = self.samples(now);
        orders.retain(|s| own.iter().all(|o| o.number != s.number));
        orders.extend(own.iter().cloned());
        let orders: Vec<Order> = orders.iter().map(|o| self.order_view(o, now)).collect();

        let mut counts = DeskCounts::default();
        let mut queue = MinHeap::new();
        for (i, o) in orders.iter().enumerate() {
            match o.step {
                Step::Placed => counts.to_pack += 1,
                Step::Packed => counts.to_send += 1,
                Step::Sent | Step::Arriving => counts.on_the_way += 1,
                Step::ReturnAsked => counts.returns += 1,
                Step::Delivered | Step::Cancelled | Step::Returned => {}
            }
            if matches!(o.step, Step::Placed | Step::Packed) {
                let later = o.delivery.id != "express";
                queue.push((later, o.promise[1], o.at, i));
            }
        }
        let queue = queue.into_sorted_vec();
        let moves = |o: &&Order| matches!(o.step, Step::Sent | Step::Arriving | Step::ReturnAsked);
        let mut moving: Vec<Order> = orders.iter().filter(moves).cloned().collect();
        let changed = |o: &Order| o.steps.last().map(|s| s.at);
        sort_by(&mut moving, &|a, b| changed(b).cmp(&changed(a)));

        let mut days = vec![DeskDay::default(); DAYS as usize];
        for (ago, day) in (0..DAYS).rev().zip(&mut days) {
            day.ago = ago;
        }
        let mut sold = vec![Sales::default(); self.catalog.variants.len()];
        let mut sale = |ago: u32, lines: &mut dyn Iterator<Item = (u32, u32, u64)>| {
            // Older than the desk looks back: nothing to count.
            let Some(day) = (DAYS - 1).checked_sub(ago) else {
                return;
            };
            let day = &mut days[day as usize];
            day.orders += 1;
            for (variant, units, revenue) in lines {
                sold[variant as usize].add(units, revenue);
                day.units = day.units.saturating_add(units);
                day.revenue = day.revenue.saturating_add(revenue);
            }
        };
        for (i, past) in self.catalog.past.iter().enumerate() {
            let mut lines = past.products.iter().map(|&p| {
                let v = self.past_variant(i, p);
                (v, 1, u64::from(self.past_size(v).price))
            });
            sale(past.ago, &mut lines);
        }
        // The made-up orders are old orders: they are counted already.
        for o in own.iter().filter(|o| !o.sample && o.is_sold()) {
            let ago = now.div_euclid(DAY) - o.at.div_euclid(DAY);
            let mut lines = o.lines.iter().filter_map(|l| {
                let v = self.catalog.variant(&l.sku)?;
                Some((v, l.qty, l.total))
            });
            sale(ago.clamp(0, i64::from(DAYS)) as u32, &mut lines);
        }

        for (v, s) in self.catalog.variants.iter().zip(&sold) {
            if v.stock == 0 {
                counts.sold_out += 1;
            } else if days_left(v.stock, s.units).is_some_and(|d| d < SOON) {
                counts.soon += 1;
            }
        }

        let mut products = vec![Sales::default(); self.catalog.products.len()];
        let mut departments = vec![Sales::default(); self.catalog.departments.len()];
        for (v, s) in self.catalog.variants.iter().zip(&sold) {
            products[v.product as usize].add(s.units, s.revenue);
            let category = self.catalog.products[v.product as usize].category;
            departments[self.catalog.categories[category].department].add(s.units, s.revenue);
        }
        let named = self.catalog.departments.iter().zip(&departments);
        let mut departments: Vec<DeskDepartment> = named
            .map(|(d, s)| DeskDepartment {
                id: d.id.clone(),
                name: d.name.clone(),
                units: s.units,
                revenue: s.revenue,
            })
            .collect();
        sort_by(&mut departments, &|a, b| b.revenue.cmp(&a.revenue));
        let best = (0u32..).zip(&products).filter(|(_, s)| s.units > 0);
        let best = top_k(best.map(|(p, s)| ((s.units, s.revenue), p)), MOST_TOP);
        Desk {
            queue: queue.iter().map(|q| orders[q.3].clone()).collect(),
            moving,
            counts,
            low: self.low(&sold),
            days,
            departments,
            top: best
                .into_iter()
                .map(|((units, revenue), p)| TopProduct {
                    card: self.card(p),
                    units,
                    revenue,
                })
                .collect(),
        }
    }

    /// What will be sold out first, and among equals what sells best. Things
    /// that do not sell are only here when there are few of them.
    fn low(&self, sold: &[Sales]) -> Vec<LowStock> {
        let mut low: Vec<(u32, u32, usize)> = Vec::new();
        for (i, (v, s)) in self.catalog.variants.iter().zip(sold).enumerate() {
            let left = days_left(v.stock, s.units);
            if left.is_some() || v.stock <= self.catalog.store.low_stock {
                low.push((left.unwrap_or(u32::MAX), v.stock, i));
            }
        }
        sort_by(&mut low, &|a, b| {
            let units = |i: usize| sold[i].units;
            (a.0, units(b.2), a.1, a.2).cmp(&(b.0, units(a.2), b.1, b.2))
        });
        low.truncate(MOST_LOW);
        let row = |&(days, stock, i): &(u32, u32, usize)| {
            let line = self.catalog.line(i as u32, 0);
            let size = line.size_name.map(|s| format!(", {s}"));
            LowStock {
                variant: format!("{}{}", line.colour_name, size.unwrap_or_default()),
                sku: line.sku,
                item: line.item,
                slug: line.slug,
                name: line.name,
                photo: line.photo,
                stock,
                sold_30: sold[i].units,
                days_left: (sold[i].units > 0).then_some(days),
            }
        };
        low.iter().map(row).collect()
    }
}
