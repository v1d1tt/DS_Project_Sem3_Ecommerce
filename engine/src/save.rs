//! The visitor as text and back.
//!
//! The page keeps this text in the browser. It can be old, damaged or changed by
//! hand, so `load` checks everything and keeps what is still true. Stock is saved
//! as the difference from the catalogue file: a new file with new numbers stays
//! right.

use crate::basket::{Basket, Change, Edit, Item, List, MOST_UNDO};
use crate::engine::Engine;
use crate::history::History;
use crate::order::sort_by;
use crate::orders::sane_time;
use crate::shop::{COMPARED, News, Visitor};
use crate::types::{Order, Review, Shop};
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::value::RawValue;
use std::collections::HashMap;

/// Changes when the shape changes. A text with another version is not read.
const VERSION: u32 = 1;

/// More sentences than this help nobody.
const MOST_NEWS: usize = 20;

#[derive(Serialize)]
struct Saved {
    version: u32,
    /// Item numbers to names, to name things that are no longer sold.
    names: Vec<(u32, String)>,
    cart: Vec<Item>,
    later: Vec<Item>,
    promo: Option<String>,
    delivery: Option<String>,
    /// Oldest first.
    done: Vec<Change>,
    undone: Vec<Change>,
    saved: Vec<u32>,
    recent: Vec<u32>,
    compare: Vec<u32>,
    reviews: Vec<Review>,
    orders: Vec<Order>,
    stock: Vec<(String, i64)>,
    prices: Vec<(u32, u32, Option<u32>)>,
    seen: i64,
}

/// The parts of a saved text. Each one is read by itself, and each entry of a
/// list too, so a bad one does not harm the others.
struct Parts<'a> {
    parts: HashMap<String, &'a RawValue>,
    /// Something could not be read.
    broken: bool,
}

impl Parts<'_> {
    /// One part. A part that is not there was not known yet when the text was saved.
    fn one<T: DeserializeOwned + Default>(&mut self, name: &str) -> T {
        let Some(part) = self.parts.get(name) else {
            return T::default();
        };
        serde_json::from_str(part.get()).unwrap_or_else(|_| {
            self.broken = true;
            T::default()
        })
    }

    /// The entries of a list that can be read.
    fn list<T: DeserializeOwned>(&mut self, name: &str) -> Vec<T> {
        let entries: Vec<Box<RawValue>> = self.one(name);
        let good = entries.iter().map(|e| serde_json::from_str(e.get()).ok());
        let good: Vec<T> = good.flatten().collect();
        self.broken |= good.len() < entries.len();
        good
    }

    fn read(&mut self) -> Saved {
        Saved {
            version: VERSION,
            names: self.list("names"),
            cart: self.list("cart"),
            later: self.list("later"),
            promo: self.one("promo"),
            delivery: self.one("delivery"),
            done: self.list("done"),
            undone: self.list("undone"),
            saved: self.list("saved"),
            recent: self.list("recent"),
            compare: self.list("compare"),
            reviews: self.list("reviews"),
            orders: self.list("orders"),
            stock: self.list("stock"),
            prices: self.list("prices"),
            seen: self.one("seen"),
        }
    }
}

/// Tell something one time.
fn tell(news: &mut Vec<String>, sentence: impl FnOnce() -> String) {
    if news.len() < MOST_NEWS {
        let sentence = sentence();
        if !news.contains(&sentence) {
            news.push(sentence);
        }
    }
}

/// The item number in a SKU.
fn item_of(sku: &str) -> Option<u32> {
    sku.split('-').next()?.parse().ok()
}

impl Engine {
    /// Everything about the visitor as text.
    pub fn save(&self) -> String {
        let v = &self.visitor;
        let basket = &v.basket;
        let in_lists = basket.cart.iter().chain(&basket.later);
        let items = in_lists.filter_map(|i| item_of(&i.sku));
        let others = v.saved.iter().chain(&v.compare).copied();
        let reviewed = v.reviews.iter().map(|r| r.item);
        let mut named: Vec<u32> = items.chain(others).chain(reviewed).collect();
        sort_by(&mut named, &|a, b| a.cmp(b));
        named.dedup();
        let names = named.into_iter().filter_map(|item| {
            let p = self.catalog.product(item)?;
            Some((item, self.catalog.products[p as usize].name.clone()))
        });
        let stock = self.catalog.variants.iter().zip(&self.first_stock);
        let changed = stock.filter(|(v, first)| v.stock != **first);
        let saved = Saved {
            version: VERSION,
            names: names.collect(),
            cart: basket.cart.clone(),
            later: basket.later.clone(),
            promo: basket.promo.clone(),
            delivery: basket.delivery.clone(),
            done: basket.history.done().to_vec(),
            undone: basket.history.undone().to_vec(),
            saved: v.saved.clone(),
            recent: v.recent.keys_mru(),
            compare: v.compare.clone(),
            reviews: v.reviews.clone(),
            orders: v.orders.clone(),
            stock: changed
                .map(|(v, first)| (v.sku.clone(), i64::from(v.stock) - i64::from(*first)))
                .collect(),
            prices: v.prices.clone(),
            seen: v.seen,
        };
        // Only numbers, texts and lists: this cannot fail.
        serde_json::to_string(&saved).unwrap_or_default()
    }

    /// Start again from a saved text. Things that are gone and entries that cannot
    /// be read are dropped with a notice. A text of another version, or one that is
    /// no JSON, gives a fresh start. An empty text means that nothing is saved.
    pub fn load(&mut self, text: &str) -> Shop {
        self.start_fresh();
        let mut news = News::default();
        let parts = serde_json::from_str(text).unwrap_or_default();
        let mut parts = Parts {
            parts,
            broken: false,
        };
        match parts.one::<u32>("version") {
            VERSION => {
                let saved = parts.read();
                if parts.broken {
                    news.shop.push(
                        "We could not read a part of what was saved on this device. The rest is here."
                            .into(),
                    );
                }
                self.restore(saved, &mut news);
            }
            _ if text.is_empty() => {}
            _ => news.shop.push(
                "We could not read what was saved on this device, so the store starts fresh."
                    .into(),
            ),
        }
        self.count_units();
        self.shop_with(news)
    }

    /// Forget the visitor, and put stock and prices back to the catalogue file.
    fn start_fresh(&mut self) {
        for v in 0..self.first_stock.len() {
            if self.catalog.variants[v].stock != self.first_stock[v] {
                self.set_stock(v as u32, self.first_stock[v]);
            }
        }
        for (product, sizes) in std::mem::take(&mut self.first_sizes) {
            self.catalog.products[product as usize].sizes = sizes;
            self.index.price_changed(&self.catalog, product);
        }
        for review in std::mem::take(&mut self.visitor.reviews) {
            self.count_stars(&review, |n| n - 1);
        }
        self.visitor = Visitor::default();
    }

    fn restore(&mut self, saved: Saved, news: &mut News) {
        for (sku, change) in &saved.stock {
            if let Some(v) = self.catalog.variant(sku) {
                let first = i64::from(self.first_stock[v as usize]);
                let count = first.saturating_add(*change).clamp(0, i64::from(u32::MAX));
                self.set_stock(v, count as u32);
            }
        }
        for &(item, price, was) in &saved.prices {
            // A price that is too high was never set here: leave it out.
            let _ = self.set_price(item, price, was);
        }
        let name = |item: u32| match saved.names.iter().find(|n| n.0 == item) {
            Some((_, name)) => name.clone(),
            None => format!("Product {item}"),
        };
        let gone = |item: u32| format!("{} is no longer sold.", name(item));

        let mut items = |list: Vec<Item>| {
            let mut out: Vec<Item> = Vec::new();
            for mut i in list {
                if self.catalog.variant(&i.sku).is_none() {
                    let item = item_of(&i.sku).unwrap_or(0);
                    tell(&mut news.cart, || match self.catalog.product(item) {
                        Some(_) => {
                            format!("{} is no longer sold in this colour or size.", name(item))
                        }
                        None => gone(item),
                    });
                } else if i.qty > 0 && out.iter().all(|o| o.sku != i.sku) {
                    i.qty = i.qty.min(self.catalog.store.max_per_line);
                    out.push(i);
                }
            }
            out
        };
        let (cart, later) = (items(saved.cart), items(saved.later));
        let promo = saved.promo.filter(|code| {
            let known = self.catalog.promo(code).is_some();
            if !known {
                let code: String = code.chars().take(30).collect();
                news.cart
                    .push(format!("The code {code} does not work any more."));
            }
            known
        });
        let ways = &self.catalog.store.delivery;
        let delivery = saved.delivery.filter(|id| ways.iter().any(|d| d.id == *id));

        let mut known = |items: Vec<u32>, named: bool| {
            let mut out: Vec<u32> = Vec::new();
            for item in items {
                if self.catalog.product(item).is_none() {
                    if named {
                        tell(&mut news.shop, || gone(item));
                    }
                } else if !out.contains(&item) {
                    out.push(item);
                }
            }
            out
        };
        let v = &mut self.visitor;
        v.saved = known(saved.saved, true);
        v.compare = known(saved.compare, true);
        v.compare.truncate(COMPARED);
        // Nobody misses a page they only looked at.
        for item in known(saved.recent, false).into_iter().rev() {
            v.recent.put(item, ());
        }
        let reviewed = saved.reviews.iter().map(|r| r.item).collect();
        let mut reviewed = known(reviewed, true);
        let mut reviews = saved.reviews;
        reviews.retain_mut(|r| {
            r.at = sane_time(r.at);
            let first = reviewed.iter().position(|i| *i == r.item);
            // One review for each product.
            let first = first.map(|i| reviewed.swap_remove(i));
            first.is_some() && (1..=5).contains(&r.stars)
        });
        for order in saved.orders {
            if order.is_sound() && v.orders.iter().all(|o| o.number != order.number) {
                v.orders.push(order);
            } else {
                let number: String = order.number.chars().take(30).collect();
                tell(&mut news.shop, || {
                    format!("We could not read the order {number}.")
                });
            }
        }
        v.seen = if saved.seen == 0 {
            0
        } else {
            sane_time(saved.seen)
        };

        let mut changes = saved.done.iter().chain(&saved.undone);
        let possible = changes.all(|c| c.edits.iter().all(|e| self.is_possible(e)));
        let mut basket = Basket {
            cart,
            later,
            promo,
            delivery,
            history: History::restore(saved.done, saved.undone, MOST_UNDO),
        };
        // When something was dropped, the old changes do not fit any more.
        if !possible || !basket.history_fits() {
            basket.history.clear();
        }
        self.visitor.basket = basket;
        for review in reviews.into_iter().rev() {
            self.add_review(review);
        }
    }

    /// Can this edit be a real one in this store?
    fn is_possible(&self, edit: &Edit) -> bool {
        let code = |c: &Option<String>| c.as_ref().is_none_or(|c| self.catalog.promo(c).is_some());
        let ways = &self.catalog.store.delivery;
        let way = |w: &Option<String>| w.as_ref().is_none_or(|w| ways.iter().any(|d| d.id == *w));
        match edit {
            Edit::Number {
                list: List::Cart | List::Later,
                sku,
                from,
                to,
                ..
            } => {
                let most = self.catalog.store.max_per_line;
                self.catalog.variant(sku).is_some() && *from <= most && *to <= most
            }
            Edit::Promo { from, to } => code(from) && code(to),
            Edit::Delivery { from, to } => way(from) && way(to),
        }
    }
}
