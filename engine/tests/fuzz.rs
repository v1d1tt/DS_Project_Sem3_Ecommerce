//! Random and damaged input. The only question: does everything still answer?

mod common;

use common::{Dice, catalog, store};
use engine::Engine;
use engine::types::{Address, Event, Filters, Query, Range, Space, Step};
use proptest::prelude::*;
use std::cell::RefCell;

/// Pieces that the readers of the text care about.
const PIECES: [&str; 54] = [
    "under",
    "over",
    "between",
    "and",
    "to",
    "from",
    "-",
    "$",
    "60",
    "1,200",
    "0.5",
    ".",
    "\"",
    "'",
    "cm",
    "m",
    "in",
    "ft",
    "wide",
    "high",
    "long",
    "deep",
    "for",
    "women",
    "sale",
    "on",
    "cheapest",
    "red",
    "navy",
    "light",
    "sofa",
    "sneekers",
    "chiar",
    "é",
    "İ",
    "🛋",
    "\u{301}",
    "\u{0}",
    "99999999999999999999",
    "best",
    "rated",
    "less",
    "than",
    "x",
    "no",
    "about",
    "max",
    "+",
    "<",
    "'6",
    "room",
    "bathmat",
    "book",
    "case",
];

fn text() -> impl Strategy<Value = String> {
    let pieces = prop::collection::vec((prop::sample::select(&PIECES[..]), any::<bool>()), 0..12);
    let joined = pieces.prop_map(|list| {
        let parts = list
            .iter()
            .map(|(p, space)| format!("{p}{}", if *space { " " } else { "" }));
        parts.collect::<String>()
    });
    prop_oneof![3 => joined, 1 => ".{0,80}", 1 => "[a-z ]{0,30}", 1 => "[a-z ]{250,400}"]
}

fn number() -> impl Strategy<Value = Option<f64>> {
    prop::option::of(prop_oneof![
        any::<f64>(),
        -10.0..100_000.0f64,
        Just(f64::NAN),
        Just(f64::INFINITY),
        Just(f64::NEG_INFINITY),
    ])
}

thread_local! {
    static STORE: RefCell<Engine> = RefCell::new(store());
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(1500))]
    #[test]
    fn browse_and_suggest_answer_any_text(
        text in text(),
        department in prop::option::of(prop_oneof![Just("decor".to_string()), ".{0,6}"]),
        ends in [number(), number(), number(), number(), number()],
        value in ".{0,12}",
        (page, per_page) in (any::<u32>(), any::<u32>()),
    ) {
        STORE.with_borrow_mut(|engine| {
            let [a, b, w, d, rating] = ends;
            let mut filters = Filters::default();
            if page % 3 == 0 {
                let range = Some(Range { from: a, to: b });
                filters = Filters { price: range, width: range, fits: Some(Space { w, d, h: a }), rating, ..filters };
                filters.attributes.insert("height".into(), vec![value.clone()]);
                filters.attributes.insert("seats".into(), vec![format!("{value}..{value}")]);
                filters.colour.push(value);
            }
            let q = Query { text: text.clone(), department: department.clone(), filters, page, per_page, ..Query::default() };
            let listing = engine.browse(&q);
            prop_assert!(listing.cards.len() as u32 <= listing.total);
            prop_assert!(listing.page >= 1 && listing.page <= listing.pages);
            for r in &listing.readings {
                prop_assert!(text.contains(&r.phrase), "{:?}", r);
                prop_assert!(r.without.len() < text.len());
            }
            for r in &listing.rescue {
                prop_assert!(r.total > 0);
            }
            let s = engine.suggest(&text, department.as_deref());
            prop_assert!(s.searches.len() <= 6 && s.cards.len() <= 6 && s.categories.len() <= 4);
            Ok(())
        })?;
    }

    #[test]
    fn load_reads_any_text(text in "\\PC{0,200}") {
        STORE.with_borrow_mut(|engine| {
            let shop = engine.load(&text);
            // An empty text means that nothing is saved. That is no news.
            prop_assert_eq!(shop.notices.is_empty(), text.is_empty());
            prop_assert!(shop.cart.lines.is_empty());
            Ok(())
        })?;
    }

    /// A real saved text with some bytes or numbers changed: it either loads or
    /// starts fresh, and the shop works after it.
    #[test]
    fn load_reads_a_damaged_text(seed in any::<u64>()) {
        thread_local!(static SAVED: String = saved());
        let dice = &mut Dice(seed);
        let mut text: Vec<char> = SAVED.with(|s| s.chars().collect());
        for _ in 0..1 + dice.below(4) {
            let at = dice.below(text.len());
            match dice.below(5) {
                0 => { text.remove(at); }
                1 => text.truncate(at.max(1)),
                // A digit stays a digit, so the JSON stays whole.
                _ => {
                    let digits: Vec<usize> = (0..text.len()).filter(|&i| text[i].is_ascii_digit()).collect();
                    if !digits.is_empty() {
                        let i = *dice.pick(&digits);
                        text[i] = *dice.pick(&['0', '1', '9']);
                        if dice.one_in(3) { text.insert(i, '9'); }
                    }
                }
            }
        }
        let text: String = text.into_iter().collect();
        STORE.with_borrow_mut(|engine| {
            engine.load(&text);
            let again = engine.save();
            let shop = engine.shop();
            prop_assert_eq!(&engine.load(&again).cart, &shop.cart);
            engine.desk(1_800_000_000_000);
            for event in [Event::Undo, Event::Undo, Event::Redo, Event::Empty] {
                engine.apply(event).unwrap();
            }
            engine.load("");
            Ok(())
        })?;
    }

    #[test]
    fn events_with_odd_values_are_refused_or_done(
        sku in prop_oneof![".{0,12}", Just("191031-black-and-red".to_string())],
        (n, item) in (any::<u32>(), prop_oneof![any::<u32>(), Just(191_031u32)]),
        at in any::<i64>(),
        word in ".{0,40}",
    ) {
        STORE.with_borrow_mut(|engine| {
            let address = Address { name: word.clone(), line1: word.clone(), ..Address::default() };
            for event in [
                Event::Stock { sku: sku.clone(), count: n },
                Event::Price { item, price: n, was: Some(n / 2) },
                Event::Add { sku: sku.clone(), qty: n },
                Event::Qty { sku: sku.clone(), qty: n },
                Event::Promo { code: word.clone() },
                Event::Delivery { id: word.clone() },
                Event::Place { at, email: word.clone(), address, note: word.clone() },
                Event::Step { number: "Y-10481".into(), to: Step::Cancelled, at },
                Event::Step { number: word.clone(), to: Step::Packed, at },
                Event::Later { sku: sku.clone() },
                Event::ToCart { sku: sku.clone() },
                Event::Review { item, stars: n % 7, fit: "larger".into(), title: word.clone(), text: word.clone(), name: word.clone(), at },
            ] {
                if let Err(sentence) = engine.apply(event) {
                    prop_assert!(sentence.ends_with('.') && sentence.len() < 200, "{}", sentence);
                }
            }
            engine.desk(at);
            engine.related(n).ok();
            engine.cards(&[n, item]);
            engine.popular(Some(&word), Some(&word), n);
            engine.load("");
            Ok(())
        })?;
    }

    #[test]
    fn a_broken_catalogue_is_an_error(text in "\\PC{0,60}") {
        prop_assert!(Engine::new(&text).is_err());
    }
}

/// A saved text with something of everything in it.
fn saved() -> String {
    let mut e = store();
    let c = catalog();
    let live: Vec<&str> = c
        .variants
        .iter()
        .filter(|v| v.stock > 8)
        .map(|v| v.sku.as_str())
        .collect();
    let at = 1_800_000_000_000;
    let item = c.products[0].item;
    let address = || Address {
        name: "A".into(),
        line1: "B 1".into(),
        city: "C".into(),
        postcode: "1".into(),
        country: "D".into(),
        ..Address::default()
    };
    let add = |i: usize| Event::Add {
        sku: live[i].into(),
        qty: 2,
    };
    for event in [
        add(0),
        add(5),
        Event::Place {
            at,
            email: "a@b.co".into(),
            address: address(),
            note: "x".into(),
        },
        Event::Step {
            number: "Y-10482".into(),
            to: Step::Packed,
            at,
        },
        Event::Step {
            number: "Y-10475".into(),
            to: Step::Packed,
            at,
        },
        add(1),
        add(2),
        add(3),
        Event::Later {
            sku: live[2].into(),
        },
        Event::Promo {
            code: "BIGFIT".into(),
        },
        Event::Undo,
        Event::Save { item, on: true },
        Event::View { item },
        Event::Compare { item, on: true },
        Event::Review {
            item,
            stars: 4,
            fit: "expected".into(),
            title: "t".into(),
            text: "t".into(),
            name: "n".into(),
            at,
        },
        Event::Stock {
            sku: live[3].into(),
            count: 1,
        },
        Event::Price {
            item,
            price: 5000,
            was: Some(6000),
        },
    ] {
        e.apply(event).unwrap();
    }
    e.save()
}
