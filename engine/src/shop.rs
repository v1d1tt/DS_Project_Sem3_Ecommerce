//! The visitor: cart, saved things, orders and reviews, and the events that
//! change them.
//!
//! An event that is not possible gives an error with one sentence and changes
//! nothing.

use crate::basket::{Basket, Edit, List};
use crate::engine::Engine;
use crate::lru::Lru;
use crate::orders::{
    FIRST_NUMBER, LAST_NUMBER, check_address, check_length, check_time, number_of,
};
use crate::types::{Address, Cart, Event, Fit, Order, Review, Shop, Step};

/// How many viewed products are remembered.
pub(crate) const RECENT: usize = 12;
/// How many products can stand side by side.
pub(crate) const COMPARED: usize = 4;

const NO_PRODUCT: &str = "This product is not in the store.";
const NOT_IN_CART: &str = "This is not in your cart.";

/// Everything that belongs to one visitor.
#[derive(Debug, Clone)]
pub(crate) struct Visitor {
    pub basket: Basket,
    /// Item numbers, the newest first.
    pub saved: Vec<u32>,
    pub recent: Lru<u32, ()>,
    /// Item numbers, in the order they were added.
    pub compare: Vec<u32>,
    pub reviews: Vec<Review>,
    /// The orders of the visitor, and the made-up orders of the desk that somebody
    /// worked on.
    pub orders: Vec<Order>,
    /// New prices: item number, price and old price.
    pub prices: Vec<(u32, u32, Option<u32>)>,
    /// The time that the last event told. The engine has no clock.
    pub seen: i64,
}

impl Default for Visitor {
    fn default() -> Self {
        Self {
            basket: Basket::default(),
            saved: Vec::new(),
            recent: Lru::new(RECENT),
            compare: Vec::new(),
            reviews: Vec::new(),
            orders: Vec::new(),
            prices: Vec::new(),
            seen: 0,
        }
    }
}

/// Things to tell the shopper one time.
#[derive(Debug, Default)]
pub(crate) struct News {
    /// About the cart.
    pub cart: Vec<String>,
    /// About everything else.
    pub shop: Vec<String>,
}

impl Engine {
    /// Everything that belongs to the visitor.
    pub fn shop(&self) -> Shop {
        self.shop_with(News::default())
    }

    pub(crate) fn shop_with(&self, news: News) -> Shop {
        let v = &self.visitor;
        let mut cart = self.cart();
        for notice in news.cart {
            if !cart.notices.contains(&notice) {
                cart.notices.push(notice);
            }
        }
        let own = v.orders.iter().rev().filter(|o| !o.sample);
        Shop {
            cart,
            saved: self.cards(&v.saved),
            recent: self.cards(&v.recent.keys_mru()),
            compare: self.cards(&v.compare),
            orders: own.map(|o| self.order_view(o, v.seen)).collect(),
            reviews: v.reviews.clone(),
            notices: news.shop,
        }
    }

    fn cart(&self) -> Cart {
        self.catalog.cart(&self.visitor.basket, self.has_ordered())
    }

    pub(crate) fn order_view(&self, order: &Order, now: i64) -> Order {
        let mut order = order.clone();
        order.refresh(now, self.catalog.store.returns_days);
        order
    }

    /// Does the visitor have an order that was not cancelled?
    fn has_ordered(&self) -> bool {
        let mut own = self.visitor.orders.iter().filter(|o| !o.sample);
        own.any(|o| o.last() != Step::Cancelled)
    }

    /// Let something happen in the shop.
    pub fn apply(&mut self, event: Event) -> Result<Shop, String> {
        let mut news = News::default();
        self.happen(event, &mut news)?;
        Ok(self.shop_with(news))
    }

    fn happen(&mut self, event: Event, news: &mut News) -> Result<(), String> {
        match event {
            Event::Add { sku, qty } => {
                let mut edits = Vec::new();
                let variant = self.variant(&sku)?;
                self.put(variant, qty, &mut edits, news)?;
                self.record("Add", variant, edits);
            }
            Event::Qty { sku, qty } => {
                let variant = self.variant(&sku)?;
                if self.visitor.basket.number(List::Cart, &sku) == 0 {
                    return Err(NOT_IN_CART.into());
                }
                if qty > 0 && self.catalog.most(variant) == 0 {
                    return Err(self.sold_out(variant));
                }
                let label = if qty == 0 { "Remove" } else { "Change" };
                let most = self.catalog.most(variant);
                if qty > most {
                    news.cart.push(self.catalog.limit_notice(variant));
                }
                let mut edits = Vec::new();
                let basket = &mut self.visitor.basket;
                basket.set(List::Cart, &sku, qty.min(most), &mut edits);
                self.record(label, variant, edits);
            }
            Event::Remove { sku } => self.take_out(List::Cart, &sku)?,
            Event::RemoveLater { sku } => self.take_out(List::Later, &sku)?,
            Event::Later { sku } => {
                let variant = self.variant(&sku)?;
                let basket = &mut self.visitor.basket;
                let qty = basket.number(List::Cart, &sku);
                if qty == 0 {
                    return Err(NOT_IN_CART.into());
                }
                let all = basket.number(List::Later, &sku).saturating_add(qty);
                let all = all.min(self.catalog.store.max_per_line);
                let mut edits = Vec::new();
                basket.set(List::Cart, &sku, 0, &mut edits);
                basket.set(List::Later, &sku, all, &mut edits);
                self.record("Save for later:", variant, edits);
            }
            Event::ToCart { sku } => {
                let variant = self.variant(&sku)?;
                let qty = self.visitor.basket.number(List::Later, &sku);
                if qty == 0 {
                    return Err("This is not in your list for later.".into());
                }
                let mut edits = Vec::new();
                self.put(variant, qty, &mut edits, news)?;
                let basket = &mut self.visitor.basket;
                basket.set(List::Later, &sku, 0, &mut edits);
                self.record("Move to cart:", variant, edits);
            }
            Event::Empty => {
                let basket = &mut self.visitor.basket;
                let mut edits = Vec::new();
                for item in basket.cart.clone() {
                    basket.set(List::Cart, &item.sku, 0, &mut edits);
                }
                basket.record("Empty the cart".into(), edits);
            }
            Event::Undo => {
                self.visitor.basket.undo();
            }
            Event::Redo => {
                self.visitor.basket.redo();
            }
            Event::Promo { code } => {
                let code: String = code.trim().chars().take(30).collect();
                if code.is_empty() {
                    return Err("Type a code first.".into());
                }
                let code = code.to_uppercase();
                let known = self.catalog.promo(&code).map(|r| r.code.clone());
                let known = known.ok_or_else(|| format!("We do not know the code {code}."))?;
                let mut edits = Vec::new();
                let label = format!("Use the code {known}");
                self.visitor.basket.set_promo(Some(known), &mut edits);
                self.visitor.basket.record(label, edits);
            }
            Event::NoPromo => {
                let basket = &mut self.visitor.basket;
                let label = format!("Remove the code {}", basket.promo.as_deref().unwrap_or(""));
                let mut edits = Vec::new();
                basket.set_promo(None, &mut edits);
                basket.record(label, edits);
            }
            Event::Delivery { id } => {
                let large = self.cart().large;
                let mut options = self.catalog.deliveries(large);
                let option = options.find(|d| d.id == id);
                let option = option.ok_or("This delivery is not possible for your cart.")?;
                let label = format!("Choose {}", option.name);
                let mut edits = Vec::new();
                self.visitor.basket.set_delivery(Some(id), &mut edits);
                self.visitor.basket.record(label, edits);
            }
            Event::Place {
                at,
                email,
                address,
                note,
            } => self.place(at, email, address, note)?,
            Event::Step { number, to, at } => self.step(&number, to, at)?,
            Event::Reorder { number } => self.reorder(&number, news)?,
            Event::Save { item, on } => {
                self.catalog.product(item).ok_or(NO_PRODUCT)?;
                let saved = &mut self.visitor.saved;
                saved.retain(|i| *i != item);
                if on {
                    saved.insert(0, item);
                }
            }
            Event::Compare { item, on } => {
                self.catalog.product(item).ok_or(NO_PRODUCT)?;
                let compare = &mut self.visitor.compare;
                if !on {
                    compare.retain(|i| *i != item);
                } else if !compare.contains(&item) {
                    if compare.len() == COMPARED {
                        return Err(format!(
                            "You can compare {COMPARED} products. Remove one first."
                        ));
                    }
                    compare.push(item);
                }
            }
            Event::NoCompare => self.visitor.compare.clear(),
            Event::View { item } => {
                self.catalog.product(item).ok_or(NO_PRODUCT)?;
                self.visitor.recent.put(item, ());
            }
            Event::ForgetViews => self.visitor.recent = Lru::new(RECENT),
            Event::Review {
                item,
                stars,
                fit,
                title,
                text,
                name,
                at,
            } => {
                self.catalog.product(item).ok_or(NO_PRODUCT)?;
                if !(1..=5).contains(&stars) {
                    return Err("Give 1 to 5 stars.".into());
                }
                let fit = match fit.as_str() {
                    "smaller" => Fit::Smaller,
                    "expected" => Fit::Expected,
                    "larger" => Fit::Larger,
                    _ => return Err("Tell us if the size is as you expected.".into()),
                };
                check_length("The title", &title, 60)?;
                check_length("Your review", &text, 600)?;
                check_length("Your name", &name, 40)?;
                let at = self.now(at)?;
                self.remove_review(item);
                self.add_review(Review {
                    item,
                    stars,
                    fit,
                    title: title.trim().into(),
                    text: text.trim().into(),
                    name: name.trim().into(),
                    at,
                });
            }
            Event::RemoveReview { item } => self.remove_review(item),
            Event::Stock { sku, count } => {
                let variant = self.variant(&sku)?;
                self.set_stock(variant, count);
            }
            Event::Price { item, price, was } => {
                self.catalog.product(item).ok_or(NO_PRODUCT)?;
                self.set_price(item, price, was)?;
            }
        }
        Ok(())
    }

    fn variant(&self, sku: &str) -> Result<u32, String> {
        self.catalog.variant(sku).ok_or(NO_PRODUCT.into())
    }

    /// Check a time and remember it. A clock that was far ahead can go back.
    fn now(&mut self, at: i64) -> Result<i64, String> {
        self.visitor.seen = check_time(at)?;
        Ok(at)
    }

    fn sold_out(&self, variant: u32) -> String {
        let v = &self.catalog.variants[variant as usize];
        let p = &self.catalog.products[v.product as usize];
        if p.sizes.len() > 1 {
            "This size is sold out.".into()
        } else if p.colours.len() > 1 {
            "This colour is sold out.".into()
        } else {
            format!("{} is sold out.", p.name)
        }
    }

    /// Put more units in the cart, as many as possible.
    fn put(
        &mut self,
        variant: u32,
        qty: u32,
        edits: &mut Vec<Edit>,
        news: &mut News,
    ) -> Result<(), String> {
        let most = self.catalog.most(variant);
        if most == 0 {
            return Err(self.sold_out(variant));
        }
        if qty == 0 {
            return Err("Choose at least one.".into());
        }
        let sku = &self.catalog.variants[variant as usize].sku;
        let basket = &mut self.visitor.basket;
        let had = basket.number(List::Cart, sku);
        let wish = had.min(most).saturating_add(qty);
        if wish > most {
            news.cart.push(self.catalog.limit_notice(variant));
        }
        // The number from before the stock went down stays.
        basket.set(List::Cart, sku, wish.min(most).max(had), edits);
        Ok(())
    }

    /// Remember a change of one product: "Remove Claw hammer".
    fn record(&mut self, what: &str, variant: u32, edits: Vec<Edit>) {
        let label = format!("{what} {}", self.catalog.name_of(variant));
        self.visitor.basket.record(label, edits);
    }

    /// A second click on "remove" finds nothing, and that is fine.
    fn take_out(&mut self, list: List, sku: &str) -> Result<(), String> {
        let variant = self.variant(sku)?;
        let mut edits = Vec::new();
        self.visitor.basket.set(list, sku, 0, &mut edits);
        self.record("Remove", variant, edits);
        Ok(())
    }

    fn place(
        &mut self,
        at: i64,
        email: String,
        address: Address,
        note: String,
    ) -> Result<(), String> {
        let cart = self.cart();
        if cart.lines.is_empty() {
            return Err("Your cart is empty.".into());
        }
        if cart.count == 0 {
            return Err("Everything in your cart is sold out.".into());
        }
        check_address(&address, &email)?;
        check_length("Your note", &note, 200)?;
        let own = self.visitor.orders.iter().filter(|o| !o.sample);
        let last = own.filter_map(|o| number_of(&o.number)).max();
        let number = last.map_or(FIRST_NUMBER, |n| n + 1);
        if number > LAST_NUMBER {
            return Err("The store cannot take more orders.".into());
        }
        let at = self.now(at)?;
        let mut order = Order::new(number, at, cart).ok_or("We cannot deliver this.")?;
        order.email = email.trim().into();
        order.address = address;
        order.note = note.trim().into();
        for line in &order.lines {
            if let Some(v) = self.catalog.variant(&line.sku) {
                let left = self.catalog.variants[v as usize].stock;
                self.set_stock(v, left.saturating_sub(line.qty));
            }
        }
        // Sold out things wait in the cart for a next time.
        let basket = &mut self.visitor.basket;
        let bought = |sku: &str| order.lines.iter().any(|l| l.sku == sku);
        basket.cart.retain(|i| !bought(&i.sku));
        basket.promo = None;
        basket.delivery = None;
        basket.history.clear();
        self.visitor.orders.push(order);
        self.count_units();
        Ok(())
    }

    fn step(&mut self, number: &str, to: Step, at: i64) -> Result<(), String> {
        let at = check_time(at)?;
        let orders = &self.visitor.orders;
        let place = orders.iter().position(|o| o.number == number);
        let mut order = match place {
            Some(i) => orders[i].clone(),
            None => {
                let mut samples = self.samples(at).into_iter();
                let sample = samples.find(|o| o.number == number);
                sample.ok_or_else(|| format!("We do not know the order {number}."))?
            }
        };
        order.go(to, at, self.catalog.store.returns_days)?;
        self.now(at)?;
        if !order.is_sold() {
            for line in &order.lines {
                if let Some(v) = self.catalog.variant(&line.sku) {
                    let left = self.catalog.variants[v as usize].stock;
                    self.set_stock(v, left.saturating_add(line.qty));
                }
            }
        }
        match place {
            Some(i) => self.visitor.orders[i] = order,
            None => self.visitor.orders.push(order),
        }
        self.count_units();
        Ok(())
    }

    fn reorder(&mut self, number: &str, news: &mut News) -> Result<(), String> {
        let mut own = self.visitor.orders.iter().filter(|o| !o.sample);
        let order = own.find(|o| o.number == number);
        let order = order.ok_or_else(|| format!("We do not know the order {number}."))?;
        let mut edits = Vec::new();
        let mut some = false;
        for line in order.lines.clone() {
            let Some(variant) = self.catalog.variant(&line.sku) else {
                news.cart.push(format!("{} is no longer sold.", line.name));
                continue;
            };
            match self.put(variant, line.qty, &mut edits, news) {
                Ok(()) => some = true,
                Err(_) => news.cart.push(self.catalog.limit_notice(variant)),
            }
        }
        if !some {
            return Err("Nothing from this order can be bought now.".into());
        }
        let label = format!("Buy order {number} again");
        self.visitor.basket.record(label, edits);
        Ok(())
    }

    /// Add a review of 1 to 5 stars, the newest first. It counts in the rating.
    pub(crate) fn add_review(&mut self, review: Review) {
        self.count_stars(&review, |n| n + 1);
        self.visitor.reviews.insert(0, review);
    }

    fn remove_review(&mut self, item: u32) {
        let mut reviews = self.visitor.reviews.iter();
        if let Some(i) = reviews.position(|r| r.item == item) {
            let review = self.visitor.reviews.remove(i);
            self.count_stars(&review, |n| n - 1);
        }
    }

    pub(crate) fn count_stars(&mut self, review: &Review, change: fn(u32) -> u32) {
        if let Some(p) = self.catalog.product(review.item) {
            let place = review.stars as usize - 1;
            let ratings = &mut self.catalog.products[p as usize].ratings;
            ratings[place] = change(ratings[place]);
            self.index.rating_changed(&self.catalog, p);
            self.cache = Lru::new(crate::engine::CACHED);
        }
    }

    /// Change the stock of a variant everywhere.
    pub(crate) fn set_stock(&mut self, variant: u32, count: u32) {
        let v = &mut self.catalog.variants[variant as usize];
        v.stock = count;
        let product = v.product;
        self.index.stock_changed(&self.catalog, product);
        self.cache = Lru::new(crate::engine::CACHED);
    }

    /// Change the price of a product everywhere.
    pub(crate) fn set_price(
        &mut self,
        item: u32,
        price: u32,
        was: Option<u32>,
    ) -> Result<(), String> {
        if let Some(product) = self.catalog.product(item) {
            let p = &self.catalog.products[product as usize];
            let sizes = &p.sizes;
            // The dearest size moves with the cheapest one.
            let dearest = sizes.iter().map(|s| s.price).max().unwrap_or(0);
            let more = dearest - p.cheapest().price;
            if price.saturating_add(more) > crate::catalog::MAX_PRICE {
                return Err("This price is too high.".into());
            }
            let first = self.first_sizes.entry(product);
            first.or_insert_with(|| sizes.clone());
            self.catalog.set_price(product, price, was);
            self.index.price_changed(&self.catalog, product);
            self.visitor.prices.retain(|p| p.0 != item);
            self.visitor.prices.push((item, price, was));
            self.cache = Lru::new(crate::engine::CACHED);
        }
        Ok(())
    }

    /// Count again what sells best: the old orders and the orders of the visitor.
    pub(crate) fn count_units(&mut self) {
        self.units.clone_from(&self.past_units);
        for order in &self.visitor.orders {
            // The made-up orders come from the old orders: they count already.
            if order.sample || !order.is_sold() {
                continue;
            }
            for line in &order.lines {
                if let Some(p) = self.catalog.product(line.item) {
                    let units = &mut self.units[p as usize];
                    *units = units.saturating_add(line.qty);
                }
            }
        }
        self.most_units = self.units.iter().copied().max().unwrap_or(0);
        self.cache = Lru::new(crate::engine::CACHED);
    }
}
