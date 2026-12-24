//! Cart, orders and saved state under random events, against plain second
//! calculations.

mod common;

use common::{CATALOG, Dice, catalog, store};
use engine::Engine;
use engine::catalog::{Catalog, PromoKind};
use engine::types::{Address, Cart, Event, Order, Shop, Size, Step};
use proptest::prelude::*;
use std::collections::{BTreeMap, BTreeSet};

const START: i64 = 1_800_000_000_000;
const DAY: i64 = 86_400_000;

const STEPS: [Step; 8] = [
    Step::Placed,
    Step::Packed,
    Step::Sent,
    Step::Arriving,
    Step::Delivered,
    Step::Cancelled,
    Step::ReturnAsked,
    Step::Returned,
];

fn address() -> Address {
    Address {
        name: "Mara".into(),
        line1: "Mill Road 1".into(),
        city: "Portland".into(),
        postcode: "97205".into(),
        country: "United States".into(),
        ..Address::default()
    }
}

/// The rule for large things, written a second time: count the sides over each limit.
fn two_people(c: &Catalog, s: &Size) -> bool {
    let rule = c.store.large;
    let over = |mm| [s.w, s.d, s.h].iter().filter(|side| **side > mm).count();
    let wide = over(rule.side) >= 1 && over(rule.middle) >= 2;
    let heavy =
        s.g.is_some_and(|g| g > rule.g || (wide && g >= rule.side_g));
    heavy || (s.g.is_none() && wide && over(rule.thick) == 3)
}

/// The cart calculated a second time, line by line, in the plainest way.
fn check_money(c: &Catalog, cart: &Cart, ordered: bool) -> Result<(), TestCaseError> {
    let (mut list, mut sub, mut grams, mut count, mut large) = (0i128, 0i128, 0i128, 0, false);
    for l in &cart.lines {
        let v = &c.variants[c.variant(&l.sku).unwrap() as usize];
        let size = &c.products[v.product as usize].sizes[v.size];
        prop_assert_eq!(l.stock, v.stock);
        prop_assert_eq!(l.max, v.stock.min(c.store.max_per_line));
        // 1 to the most, and 0 only when it is sold out.
        prop_assert!(l.qty <= l.max && (l.qty > 0 || v.stock == 0));
        prop_assert_eq!((l.price, l.was), (size.price, size.was));
        prop_assert_eq!(l.total, u64::from(l.price) * u64::from(l.qty));
        for _ in 0..l.qty {
            sub += i128::from(size.price);
            list += i128::from(size.was.unwrap_or(size.price));
            grams += i128::from(size.size.g.unwrap_or(0));
            count += 1;
            large |= two_people(c, &size.size);
        }
    }
    prop_assert_eq!(i128::from(cart.subtotal), sub);
    prop_assert_eq!(i128::from(cart.list_total), list);
    prop_assert_eq!(i128::from(cart.g), grams);
    prop_assert_eq!((cart.count, cart.large), (count, large));

    let on: Vec<_> = cart.delivery.iter().filter(|d| d.on).collect();
    prop_assert_eq!(on.len(), 1);
    let on = on[0];
    let mut off = 0;
    let mut free_code = false;
    if let Some(promo) = &cart.promo {
        let rule = c
            .store
            .promos
            .iter()
            .find(|r| r.code == promo.code)
            .unwrap();
        let fits = sub >= i128::from(rule.from) && !(rule.first_order && ordered);
        if fits {
            match rule.kind {
                PromoKind::Percent => {
                    // Round half up in whole cents.
                    let exact = sub * i128::from(rule.value);
                    off = exact / 100 + i128::from(exact % 100 >= 50);
                }
                PromoKind::Amount => off = sub.min(i128::from(rule.value)),
                PromoKind::Delivery => free_code = !large && on.id == c.store.delivery[0].id,
            }
        }
        let works = fits && (rule.kind != PromoKind::Delivery || free_code);
        prop_assert_eq!(
            cart.promo_problem.is_none(),
            works,
            "{:?}",
            &cart.promo_problem
        );
        prop_assert_eq!(i128::from(promo.amount), off);
    } else {
        prop_assert!(cart.promo_problem.is_none());
    }
    for d in &cart.delivery {
        let rule = c.store.delivery.iter().find(|r| r.id == d.id).unwrap();
        prop_assert_eq!(rule.large, large);
        prop_assert_eq!(d.price, rule.price);
    }
    let rule = c.store.delivery.iter().find(|r| r.id == on.id).unwrap();
    let missing = rule.free_from.map(|from| i128::from(from) - sub);
    let free = free_code || missing.is_some_and(|m| m <= 0);
    prop_assert_eq!(on.free, free);
    let pay = if free || count == 0 {
        0
    } else {
        i128::from(rule.price)
    };
    prop_assert_eq!(i128::from(cart.delivery_price), pay);
    let to_free = missing.filter(|_| !free && count > 0);
    prop_assert_eq!(cart.to_free.map(i128::from), to_free);
    prop_assert_eq!(i128::from(cart.total), sub - off + pay);
    Ok(())
}

/// A few things of every sort: large, small, with sizes, nearly sold out.
fn shelf(c: &Catalog) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut take = |f: &dyn Fn(usize) -> bool, n: usize| {
        let fitting = (0..c.variants.len()).filter(|&v| f(v)).step_by(7).take(n);
        out.extend(fitting.map(|v| c.variants[v].sku.clone()));
    };
    let side = |v: usize| {
        let v = &c.variants[v];
        let s = c.products[v.product as usize].sizes[v.size].size;
        s.w.max(s.d).max(s.h)
    };
    take(&|v| side(v) > 1200, 3);
    take(&|v| side(v) < 500 && c.variants[v].stock > 9, 5);
    take(&|v| c.variants[v].stock == 0, 2);
    take(&|v| (1..4).contains(&c.variants[v].stock), 3);
    let sized = |v: usize| c.products[c.variants[v].product as usize].sizes.len() > 1;
    take(&|v| sized(v), 3);
    out
}

fn event(dice: &mut Dice, c: &Catalog, shelf: &[String], shop: &Shop, at: i64) -> Event {
    let sku = dice.pick(shelf).clone();
    let item = c.products[c.variants[c.variant(&sku).unwrap() as usize].product as usize].item;
    let numbers: Vec<String> = shop.orders.iter().map(|o| o.number.clone()).collect();
    let number = |dice: &mut Dice| match numbers.len() {
        0 => "Y-10470".to_string(),
        n if dice.one_in(6) => format!("Y-{}", 10_460 + n),
        _ => dice.pick(&numbers).clone(),
    };
    match dice.below(30) {
        0..6 => Event::Add {
            sku,
            qty: dice.below(9) as u32,
        },
        6 | 7 => Event::Qty {
            sku,
            qty: dice.below(40) as u32,
        },
        8 => Event::Remove { sku },
        9 | 10 => Event::Later { sku },
        11 => Event::ToCart { sku },
        12 => Event::RemoveLater { sku },
        13 if dice.one_in(3) => Event::Empty,
        13..16 => Event::Undo,
        16 | 17 => Event::Redo,
        18 | 19 => Event::Promo {
            code: dice
                .pick(&["firstinch", "BIGFIT", " PostFree ", "NOPE"])
                .to_string(),
        },
        20 => Event::NoPromo,
        21 | 22 => Event::Delivery {
            id: dice
                .pick(&["standard", "express", "two-person"])
                .to_string(),
        },
        23 => Event::Place {
            at,
            email: "a@b.co".into(),
            address: address(),
            note: String::new(),
        },
        24..27 => {
            let number = number(dice);
            let order = shop.orders.iter().find(|o| o.number == number);
            // Mostly a step that is possible.
            let next = order
                .map(|o| o.next.clone())
                .filter(|n| !n.is_empty() && !dice.one_in(4));
            let to = *dice.pick(next.as_deref().unwrap_or(&STEPS));
            Event::Step { number, to, at }
        }
        27 => Event::Reorder {
            number: number(dice),
        },
        28 => Event::Stock {
            sku,
            count: dice.below(12) as u32,
        },
        _ => {
            let price = dice.below(90_000) as u32;
            Event::Price {
                item,
                price,
                was: dice.one_in(2).then_some(price + 500),
            }
        }
    }
}

type Held = Vec<(String, u32)>;

/// What a cart holds, without the words around it.
fn held(cart: &Cart) -> (Held, Held, Option<String>) {
    let list =
        |lines: &[engine::types::Line]| lines.iter().map(|l| (l.sku.clone(), l.qty)).collect();
    (
        list(&cart.lines),
        list(&cart.later),
        cart.promo.as_ref().map(|p| p.code.clone()),
    )
}

/// Notices about one click are not part of the state.
fn quiet(mut shop: Shop) -> Shop {
    shop.cart.notices.clear();
    shop.notices.clear();
    shop
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(60))]
    #[test]
    fn a_shop_under_random_events(seed in any::<u64>()) {
        let mut engine = store();
        let mut c = catalog();
        let shelf = shelf(&c);
        let dice = &mut Dice(seed);
        let mut at = START;
        for _ in 0..80 {
            at += dice.below(20) as i64 * DAY / 4;
            let before = engine.shop();
            let event = event(dice, &c, &shelf, &before, at);
            let answer = engine.apply(event.clone());
            let after = engine.shop();
            let ok = answer.is_ok();
            if let Ok(answer) = answer {
                prop_assert_eq!(quiet(answer), quiet(after.clone()));
            } else {
                prop_assert_eq!(&after, &before, "an error changes nothing: {:?}", &event);
            }

            // Follow stock and prices in a second catalogue.
            let mut move_stock = |order: &Order, back: bool| {
                for l in &order.lines {
                    let v = c.variant(&l.sku).unwrap() as usize;
                    let stock = &mut c.variants[v].stock;
                    *stock = if back { *stock + l.qty } else { *stock - l.qty };
                }
            };
            match &event {
                Event::Place { .. } if ok => {
                    let order = &after.orders[0];
                    let cart = &before.cart;
                    move_stock(order, false);
                    prop_assert_eq!(after.orders.len(), before.orders.len() + 1);
                    prop_assert_eq!(&order.number, &format!("Y-{}", 10_482 + before.orders.len()));
                    prop_assert_eq!((order.total, order.subtotal), (cart.total, cart.subtotal));
                    prop_assert!(after.cart.undo.is_none() && after.cart.redo.is_none());
                    prop_assert!(after.cart.lines.iter().all(|l| cart.lines.iter().any(|b| b.sku == l.sku && b.qty == 0)));
                }
                Event::Place { .. } => prop_assert_eq!(before.cart.count, 0),
                Event::Step { number, to: to @ (Step::Cancelled | Step::Returned), .. } if ok => {
                    let mut own = after.orders.iter();
                    if let Some(order) = own.find(|o| o.number == *number) {
                        prop_assert_eq!(order.step, *to);
                        move_stock(order, true);
                    } else {
                        // A made-up order gave its things back: read the stock again.
                        for order in engine_samples(&engine, number) { move_stock(&order, true); }
                    }
                }
                Event::Stock { sku, count } => {
                    let v = c.variant(sku).unwrap() as usize;
                    c.variants[v].stock = *count;
                }
                Event::Price { item, price, was } => {
                    c.set_price(c.product(*item).unwrap(), *price, *was);
                }
                Event::Undo if ok && before.cart.undo.is_some() => {
                    engine.apply(Event::Redo).unwrap();
                    prop_assert_eq!(held(&engine.shop().cart), held(&before.cart));
                    engine.apply(Event::Undo).unwrap();
                }
                Event::Add { sku, qty } if ok => {
                    let number = |s: &Shop| s.cart.lines.iter().find(|l| l.sku == *sku).map_or(0, |l| l.qty);
                    let line = after.cart.lines.iter().find(|l| l.sku == *sku).unwrap();
                    prop_assert_eq!(line.qty, (number(&before) + qty).min(line.max));
                }
                _ => {}
            }
            let ordered = after.orders.iter().any(|o| o.step != Step::Cancelled);
            check_money(&c, &after.cart, ordered)?;
        }

        // The saved text brings everything back, also into a store that was used.
        let shop = engine.shop();
        let text = engine.save();
        let mut other = store();
        other.apply(Event::Add { sku: shelf[4].clone(), qty: 2 }).unwrap();
        other.apply(Event::Price { item: c.products[0].item, price: 1, was: None }).unwrap();
        for store in [&mut other, &mut engine] {
            prop_assert_eq!(store.load(&text), shop.clone());
            prop_assert_eq!(store.save(), text.clone());
        }
        // And the undo history works the same after it.
        for _ in 0..5 {
            prop_assert_eq!(engine.apply(Event::Undo).unwrap(), other.apply(Event::Undo).unwrap());
        }
    }

    /// The model: only the step, and the day of the delivery.
    #[test]
    fn an_order_follows_the_table(moves in prop::collection::vec((0usize..8, 0i64..40), 1..25)) {
        let mut engine = store();
        let sku = shelf(&catalog())[4].clone();
        engine.apply(Event::Add { sku, qty: 1 }).unwrap();
        engine.apply(Event::Place { at: START, email: "a@b.co".into(), address: address(), note: String::new() }).unwrap();
        let (mut step, mut at, mut delivered) = (Step::Placed, START, None);
        for (to, days) in moves {
            at += days * DAY;
            let to = STEPS[to];
            use Step::*;
            let allowed = match (step, to) {
                (Placed, Packed | Cancelled) | (Packed, Sent | Cancelled) => true,
                (Sent, Arriving) | (Arriving, Delivered) => true,
                (Delivered, ReturnAsked) => delivered.is_some_and(|d| at <= d + 60 * DAY),
                (ReturnAsked, Returned | Delivered) => true,
                _ => false,
            };
            let answer = engine.apply(Event::Step { number: "Y-10482".into(), to, at });
            prop_assert_eq!(answer.is_ok(), allowed, "{:?} to {:?}", step, to);
            if allowed {
                step = to;
                if to == Delivered && delivered.is_none() { delivered = Some(at); }
                let order = &engine.shop().orders[0];
                prop_assert_eq!(order.step, step);
                prop_assert_eq!(order.can_cancel, matches!(step, Placed | Packed));
                prop_assert_eq!(order.return_until, delivered.map(|d| d + 60 * DAY));
            }
        }
    }
}

/// A made-up order that somebody worked on, as the desk knows it.
fn engine_samples(engine: &Engine, number: &str) -> Vec<Order> {
    let text: serde_json::Value = serde_json::from_str(&engine.save()).unwrap();
    let orders: Vec<Order> = serde_json::from_value(text["orders"].clone()).unwrap();
    orders.into_iter().filter(|o| o.number == number).collect()
}

fn said(engine: &mut Engine, event: Event) -> String {
    engine.apply(event).unwrap_err()
}

#[test]
fn every_missing_thing_has_its_own_sentence() {
    let mut e = store();
    let place = |address: Address, email: &str| Event::Place {
        at: START,
        email: email.into(),
        address,
        note: String::new(),
    };
    let mut sentences = vec![said(&mut e, place(address(), "a@b.co"))];
    let sku = shelf(&catalog())[4].clone();
    e.apply(Event::Add { sku, qty: 1 }).unwrap();
    for cut in [
        |a: &mut Address| a.name.clear(),
        |a: &mut Address| a.line1 = "  ".into(),
        |a: &mut Address| a.city.clear(),
        |a: &mut Address| a.postcode.clear(),
        |a: &mut Address| a.country.clear(),
    ] {
        let mut a = address();
        cut(&mut a);
        sentences.push(said(&mut e, place(a, "a@b.co")));
    }
    sentences.push(said(&mut e, place(address(), "")));
    sentences.push(said(&mut e, place(address(), "a@b")));
    let different: BTreeSet<&String> = sentences.iter().collect();
    assert_eq!(different.len(), sentences.len(), "{sentences:?}");
    e.apply(place(address(), "a@b.co")).unwrap();
    let sent = Event::Step {
        number: "Y-10482".into(),
        to: Step::Sent,
        at: START,
    };
    let sentence = said(&mut e, sent);
    assert!(
        sentence.contains("placed") && sentence.contains("sent"),
        "{sentence}"
    );
}

#[test]
fn lists_have_their_limits() {
    let mut e = store();
    let items: Vec<u32> = catalog().products.iter().map(|p| p.item).take(20).collect();
    for &item in &items {
        e.apply(Event::View { item }).unwrap();
    }
    e.apply(Event::View { item: items[15] }).unwrap();
    let recent: Vec<u32> = e.shop().recent.iter().map(|c| c.item).collect();
    let mut want: Vec<u32> = items[8..]
        .iter()
        .rev()
        .copied()
        .filter(|i| *i != items[15])
        .collect();
    want.insert(0, items[15]);
    assert_eq!(recent, want);

    for &item in &items[..4] {
        e.apply(Event::Compare { item, on: true }).unwrap();
    }
    e.apply(Event::Compare {
        item: items[0],
        on: true,
    })
    .unwrap();
    said(
        &mut e,
        Event::Compare {
            item: items[4],
            on: true,
        },
    );
    assert_eq!(e.shop().compare.len(), 4);
    e.apply(Event::Save {
        item: items[1],
        on: true,
    })
    .unwrap();
    e.apply(Event::Save {
        item: items[2],
        on: true,
    })
    .unwrap();
    e.apply(Event::Save {
        item: items[1],
        on: false,
    })
    .unwrap();
    assert_eq!(
        e.shop().saved.iter().map(|c| c.item).collect::<Vec<_>>(),
        [items[2]]
    );
}

#[test]
fn an_order_makes_a_product_more_popular() {
    let mut e = store();
    let c = catalog();
    let place = |c: &str, e: &Engine| {
        let all = e.popular(None, Some(c), 200);
        all.iter().map(|c| c.item).collect::<Vec<_>>()
    };
    // Something that sells badly, with enough stock.
    let last = *place("glasses-mugs", &e).last().unwrap();
    let p = &c.products[c.product(last).unwrap() as usize];
    let sku = c.variants[p.first_variant as usize].sku.clone();
    e.apply(Event::Stock {
        sku: sku.clone(),
        count: 500,
    })
    .unwrap();
    for i in 0..10 {
        e.apply(Event::Add {
            sku: sku.clone(),
            qty: 20,
        })
        .unwrap();
        e.apply(Event::Place {
            at: START + i,
            email: "a@b.co".into(),
            address: address(),
            note: String::new(),
        })
        .unwrap();
    }
    assert_eq!(place("glasses-mugs", &e)[0], last);
    for i in 0..10 {
        let number = format!("Y-{}", 10_482 + i);
        e.apply(Event::Step {
            number,
            to: Step::Cancelled,
            at: START + 20,
        })
        .unwrap();
    }
    assert_ne!(place("glasses-mugs", &e)[0], last);
}

#[test]
fn a_product_that_is_gone_is_dropped_by_name() {
    let mut e = store();
    let c = catalog();
    let skus = shelf(&c);
    let (stays, goes) = (&skus[4], &skus[5]);
    let gone = c.products[c.variants[c.variant(goes).unwrap() as usize].product as usize].clone();
    e.apply(Event::Add {
        sku: goes.clone(),
        qty: 1,
    })
    .unwrap();
    e.apply(Event::Add {
        sku: stays.clone(),
        qty: 1,
    })
    .unwrap();
    e.apply(Event::Save {
        item: gone.item,
        on: true,
    })
    .unwrap();
    let text = e.save();
    // The same file without this product.
    let mut file: serde_json::Value = serde_json::from_str(CATALOG).unwrap();
    file["orders"] = serde_json::json!([]);
    let products = file["products"].as_array_mut().unwrap();
    products.retain(|p| p["item"] != gone.item);
    let mut e = Engine::new(&file.to_string()).unwrap();
    let shop = e.load(&text);
    assert_eq!(shop.cart.lines.len(), 1);
    assert_eq!(shop.cart.undo, None);
    let sentence = format!("{} is no longer sold.", gone.name);
    assert_eq!(shop.cart.notices, std::slice::from_ref(&sentence));
    assert_eq!(shop.notices, [sentence]);
}

#[test]
fn the_desk_counts_and_sorts() {
    let mut e = store();
    let c = catalog();
    let now = START + 5;
    let first = e.desk(now);
    assert_eq!(e.desk(now), first);
    assert_eq!(first.queue.len(), 14);
    assert!(first.queue.iter().all(|o| o.sample));
    assert!(
        first
            .queue
            .is_sorted_by_key(|o| (o.delivery.id != "express", o.promise[1], o.at))
    );
    assert!(first.low.len() <= 80 && first.top.len() == 10);
    assert!(first.low.is_sorted_by_key(|l| (
        l.days_left.unwrap_or(u32::MAX),
        std::cmp::Reverse(l.sold_30)
    )));
    let empty = c.variants.iter().filter(|v| v.stock == 0).count();
    assert_eq!(first.counts.sold_out as usize, empty);
    assert!(first.counts.soon > 0);
    assert!(
        first
            .departments
            .is_sorted_by_key(|d| std::cmp::Reverse(d.revenue))
    );
    assert!(first.top.is_sorted_by_key(|t| std::cmp::Reverse(t.units)));
    let agos: Vec<u32> = first.days.iter().map(|d| d.ago).collect();
    assert_eq!(agos, (0..30).rev().collect::<Vec<_>>());

    // The sums, counted straight from the old orders.
    let mut orders = BTreeMap::new();
    for o in c.past.iter().filter(|o| o.ago < 30) {
        let day: &mut (u32, u32) = orders.entry(o.ago).or_default();
        *day = (day.0 + 1, day.1 + o.products.len() as u32);
    }
    for d in &first.days {
        assert_eq!(
            (d.orders, d.units),
            orders.get(&d.ago).copied().unwrap_or_default()
        );
    }
    let revenue: u64 = first.days.iter().map(|d| d.revenue).sum();
    assert_eq!(
        revenue,
        first.departments.iter().map(|d| d.revenue).sum::<u64>()
    );

    // Work on a made-up order, and an order of the visitor.
    let sku = shelf(&c)[4].clone();
    e.apply(Event::Add { sku, qty: 3 }).unwrap();
    e.apply(Event::Place {
        at: now,
        email: "a@b.co".into(),
        address: address(),
        note: String::new(),
    })
    .unwrap();
    let sample = first
        .queue
        .iter()
        .find(|o| o.step == Step::Placed)
        .unwrap()
        .number
        .clone();
    for to in [Step::Packed, Step::Sent] {
        e.apply(Event::Step {
            number: sample.clone(),
            to,
            at: now,
        })
        .unwrap();
    }
    let text = e.save();
    e.load(&text);
    let desk = e.desk(now);
    assert_eq!(desk.queue.len(), 14);
    assert!(
        desk.queue
            .iter()
            .any(|o| o.number == "Y-10482" && !o.sample)
    );
    assert_eq!(desk.counts.on_the_way, 1);
    assert_eq!(desk.moving.len(), 1);
    assert_eq!(desk.moving[0].number, sample);
    assert_eq!(desk.days[29].units, first.days[29].units + 3);
    // Made-up orders are not orders of the visitor.
    assert_eq!(e.shop().orders.len(), 1);
}

#[test]
fn choices_are_every_colour_in_every_size_with_what_is_left() {
    let mut engine = store();
    let c = catalog();
    for p in &c.products {
        let choices = engine.choices(p.item).unwrap();
        assert_eq!(choices.len(), p.colours.len() * p.sizes.len());
        for (choice, v) in choices.iter().zip(p.variants()) {
            let v = &c.variants[v as usize];
            let size = &p.sizes[v.size];
            assert_eq!(choice.sku, v.sku);
            assert_eq!(choice.colour, p.colours[v.colour].id);
            assert_eq!(choice.size, size.label.as_ref().map(|l| l.0.clone()));
            assert_eq!((choice.price, choice.was), (size.price, size.was));
            assert_eq!(choice.left, v.stock);
        }
    }
    let first = &engine.choices(c.products[0].item).unwrap()[0];
    let (sku, count) = (first.sku.clone(), first.left + 7);
    engine.apply(Event::Stock { sku, count }).unwrap();
    assert_eq!(engine.choices(c.products[0].item).unwrap()[0].left, count);
    assert!(engine.choices(1).is_err());
}

/// A SKU of a product with one size, with this many units left or more.
fn plain(c: &Catalog, large: bool, stock: u32) -> (String, u32) {
    let fits = c.variants.iter().find(|v| {
        let p = &c.products[v.product as usize];
        let line = c.line(c.variant(&v.sku).unwrap(), 1);
        p.sizes.len() == 1 && v.stock >= stock && line.large == large
    });
    let v = fits.unwrap();
    (v.sku.clone(), c.products[v.product as usize].item)
}

#[test]
fn two_people_bring_a_sofa_but_not_a_yoga_towel() {
    let c = catalog();
    let large = |slug: &str| {
        let p = c.products.iter().position(|p| p.slug == slug).unwrap();
        let own = (0..c.variants.len()).filter(|v| c.variants[*v].product as usize == p);
        let mut answers: Vec<_> = own.map(|v| c.line(v as u32, 1).large).collect();
        answers.dedup();
        answers
    };
    for slug in [
        "yoga-towel",
        "brushstroke-rug",
        "paisley-wool-rug",
        "seaglass-pendant",
        "faux-fur-throw",
    ] {
        assert_eq!(large(slug), [false], "{slug}");
    }
    for slug in ["sorrel-tufted-sofa", "comb-textured-chest-of-drawers"] {
        assert_eq!(large(slug), [true], "{slug}");
    }
}

#[test]
fn a_thing_is_large_only_over_the_limits() {
    let rule = catalog().store.large;
    let (side, middle, thick) = (rule.side, rule.middle, rule.thick);
    let holds = |w, d, h, g| rule.holds(&Size { w, d, h, g });
    assert!(!holds(10, 10, 10, Some(rule.g)));
    assert!(holds(10, 10, 10, Some(rule.g + 1)));
    assert!(holds(10, middle + 1, side + 1, Some(rule.side_g)));
    assert!(!holds(10, middle + 1, side + 1, Some(rule.side_g - 1)));
    assert!(!holds(middle, 10, side + 1, Some(rule.side_g)));
    assert!(!holds(side, side, side, Some(rule.side_g)));
    assert!(holds(side + 1, thick + 1, middle + 1, None));
    assert!(!holds(side + 1, thick, middle + 1, None));
}

fn add(sku: &str, qty: u32) -> Event {
    Event::Add {
        sku: sku.into(),
        qty,
    }
}

fn place(at: i64) -> Event {
    Event::Place {
        at,
        email: "a@b.co".into(),
        address: address(),
        note: String::new(),
    }
}

fn step(number: &str, to: Step, at: i64) -> Event {
    Event::Step {
        number: number.into(),
        to,
        at,
    }
}

#[test]
fn a_code_never_makes_the_cart_dearer() {
    let c = catalog();
    for (large, price, code) in [
        (true, 90_000, "BIGFIT"),
        (true, 93_999, "BIGFIT"),
        (false, 7_500, "FIRSTINCH"),
        (false, 8_000, "FIRSTINCH"),
    ] {
        let mut e = store();
        let (sku, item) = plain(&c, large, 1);
        let was = None;
        e.apply(Event::Price { item, price, was }).unwrap();
        let before = e.apply(add(&sku, 1)).unwrap().cart;
        assert_eq!(before.delivery_price, 0);
        let code = code.into();
        let after = e.apply(Event::Promo { code }).unwrap().cart;
        let off = after.promo.unwrap().amount;
        assert_eq!(after.total, before.total - off, "{price}");
    }
}

#[test]
fn a_clock_that_was_wrong_once_does_not_end_the_time_for_returns() {
    let mut e = store();
    let (sku, item) = plain(&catalog(), false, 2);
    e.apply(add(&sku, 1)).unwrap();
    e.apply(place(START)).unwrap();
    for to in [Step::Packed, Step::Sent, Step::Arriving, Step::Delivered] {
        e.apply(step("Y-10482", to, START)).unwrap();
    }
    let review = |at| Event::Review {
        item,
        stars: 5,
        fit: "expected".into(),
        title: String::new(),
        text: "Good.".into(),
        name: String::new(),
        at,
    };
    assert!(!e.apply(review(START + 900 * DAY)).unwrap().orders[0].can_return);
    assert!(e.apply(review(START + DAY)).unwrap().orders[0].can_return);
}

#[test]
fn an_order_of_the_dearest_things_survives_a_reload() {
    let mut e = store();
    let c = catalog();
    let sized = c.products.iter().find(|p| {
        let dearer = |s: &engine::catalog::SizeChoice| s.price > p.cheapest().price;
        p.sizes.iter().any(dearer)
            && c.variants[p.first_variant as usize..][..p.sizes.len()]
                .iter()
                .all(|v| v.stock > 0)
    });
    let sized = sized.unwrap();
    let price = engine::catalog::MAX_PRICE;
    let answer = e.apply(Event::Price {
        item: sized.item,
        price,
        was: None,
    });
    for v in &c.variants[sized.first_variant as usize..][..sized.sizes.len()] {
        e.apply(add(&v.sku, 1)).unwrap();
    }
    e.apply(place(START)).unwrap();
    let shop = e.load(&e.save());
    assert!(shop.notices.is_empty(), "{:?}", shop.notices);
    assert_eq!(shop.orders.len(), 1);
    assert!(answer.is_err());
}

#[test]
fn a_new_price_does_not_change_old_sales() {
    let mut e = store();
    let before = e.desk(START);
    for p in &catalog().products {
        let (item, price, was) = (p.item, 1, Some(2));
        e.apply(Event::Price { item, price, was }).unwrap();
    }
    let after = e.desk(START);
    assert_eq!(after.days, before.days);
    assert_eq!(after.departments, before.departments);
    let totals = |orders: &[Order]| {
        orders
            .iter()
            .map(|o| (o.list_total, o.total))
            .collect::<Vec<_>>()
    };
    assert_eq!(totals(&after.queue), totals(&before.queue));
}

#[test]
fn one_more_of_a_thing_that_runs_out_does_not_lower_the_wish() {
    let mut e = store();
    let (sku, _) = plain(&catalog(), false, 8);
    let stock = |count| Event::Stock {
        sku: sku.clone(),
        count,
    };
    e.apply(add(&sku, 8)).unwrap();
    e.apply(stock(3)).unwrap();
    assert_eq!(e.apply(add(&sku, 1)).unwrap().cart.lines[0].qty, 3);
    assert_eq!(e.apply(stock(8)).unwrap().cart.lines[0].qty, 8);
}

/// Every number in a value, however deep.
fn numbers(value: &serde_json::Value, out: &mut Vec<f64>) {
    match value {
        serde_json::Value::Number(n) => out.push(n.as_f64().unwrap()),
        serde_json::Value::Array(all) => all.iter().for_each(|v| numbers(v, out)),
        serde_json::Value::Object(all) => all.values().for_each(|v| numbers(v, out)),
        _ => {}
    }
}

/// A saved text with a cart, an order and a review, as a JSON value.
fn full() -> serde_json::Value {
    let mut e = store();
    let (sku, item) = plain(&catalog(), false, 9);
    e.apply(add(&sku, 1)).unwrap();
    e.apply(place(START)).unwrap();
    e.apply(add(&sku, 2)).unwrap();
    e.apply(add(&sku, 3)).unwrap();
    e.apply(Event::Undo).unwrap();
    e.apply(Event::Save { item, on: true }).unwrap();
    e.apply(Event::View { item }).unwrap();
    e.apply(Event::Compare { item, on: true }).unwrap();
    let review = Event::Review {
        item,
        stars: 5,
        fit: "expected".into(),
        title: String::new(),
        text: "Good.".into(),
        name: String::new(),
        at: START,
    };
    e.apply(review).unwrap();
    serde_json::from_str(&e.save()).unwrap()
}

#[test]
fn no_saved_number_is_too_large_for_a_page() {
    let huge = i64::MAX;
    let mut e = store();
    for path in [
        "/orders/0/list_total",
        "/orders/0/at",
        "/reviews/0/at",
        "/seen",
        "/orders/0/promise/0",
        "/orders/0/return_until",
    ] {
        let mut text = full();
        *text.pointer_mut(path).unwrap() = huge.into();
        let shop = e.load(&text.to_string());
        let mut all = Vec::new();
        numbers(&serde_json::to_value(&shop).unwrap(), &mut all);
        numbers(&serde_json::to_value(e.desk(START)).unwrap(), &mut all);
        assert!(
            all.iter().all(|n| n.abs() < 9_007_199_254_740_991.0),
            "{path}"
        );
        assert_eq!(shop.reviews.len(), 1, "{path}");
    }
}

#[test]
fn one_bad_part_of_the_saved_text_does_not_harm_the_rest() {
    let mut e = store();
    let whole = full();
    let cut = whole.to_string().replace("}]", "");
    assert!(e.load(&cut).notices[0].contains("starts fresh"));
    let good = e.load(&whole.to_string());
    for name in [
        "names", "cart", "later", "done", "undone", "saved", "recent", "compare", "reviews",
        "orders", "stock", "prices",
    ] {
        // A bad entry next to the good ones.
        let mut text = whole.clone();
        text[name]
            .as_array_mut()
            .unwrap()
            .insert(0, serde_json::json!({ "no": -1 }));
        let mut shop = e.load(&text.to_string());
        assert_eq!(shop.notices.len(), 1, "{name}");
        shop.notices.clear();
        assert_eq!(shop, good, "{name}");
    }
    for name in [
        "names", "cart", "later", "promo", "delivery", "done", "undone", "saved", "recent",
        "compare", "reviews", "orders", "stock", "prices", "seen",
    ] {
        // The whole part has a wrong type, or is not there.
        for gone in [false, true] {
            let mut text = whole.clone();
            text[name] = serde_json::json!(true);
            if gone {
                text.as_object_mut().unwrap().remove(name);
            }
            let shop = e.load(&text.to_string());
            assert_eq!(shop.notices.len(), usize::from(!gone), "{name}");
            assert_eq!(shop.orders.len(), usize::from(name != "orders"), "{name}");
            assert_eq!(shop.cart.lines.len(), usize::from(name != "cart"), "{name}");
            assert_eq!(shop.reviews.len(), usize::from(name != "reviews"), "{name}");
        }
    }
}

#[test]
fn a_very_long_saved_list_gives_a_few_notices() {
    let mut text = full();
    let skus = (0..60_000).map(|i| serde_json::json!({ "sku": format!("{i}-red"), "qty": 1 }));
    text["cart"].as_array_mut().unwrap().extend(skus);
    text["saved"] = (0..60_000).collect::<Vec<u32>>().into();
    text["names"] = serde_json::json!([]);
    let shop = store().load(&text.to_string());
    assert_eq!(shop.cart.lines.len(), 1);
    assert!(shop.cart.notices.len() <= 20 && shop.notices.len() <= 20);
}
