//! Browse against a plain filter and sort over all products, facets included.

mod common;

use common::{Dice, catalog, store};
use engine::Engine;
use engine::catalog::{Catalog, Product};
use engine::types::{Event, Facet, Filters, Listing, Query, Range, Sort, Space, Stock};
use proptest::prelude::*;
use std::cell::RefCell;
use std::collections::BTreeSet;

/// The store as plain lists.
struct Plain<'a> {
    catalog: &'a Catalog,
    units: Vec<u32>,
}

impl Plain<'_> {
    fn has_colour(p: &Product, wanted: &str) -> bool {
        p.colours.iter().any(|c| c.family == wanted)
    }

    fn in_stock(&self, p: &Product) -> bool {
        p.variants()
            .any(|v| self.catalog.variants[v as usize].stock > 0)
    }

    fn department(&self, p: &Product) -> &str {
        &self.catalog.departments[self.catalog.categories[p.category].department].id
    }

    fn category(&self, p: &Product) -> &str {
        &self.catalog.categories[p.category].id
    }

    /// How well a product fills a space, or nothing when it does not fit.
    fn fill(&self, p: &Product, space: &Space) -> Option<f64> {
        let share = |size: u32, end: Option<f64>| match end {
            Some(end) if f64::from(size) > end => None,
            Some(end) => Some(f64::from(size) / end),
            None => Some(1.0),
        };
        let one = |w, d| Some(share(w, space.w)? * share(d, space.d)?);
        let straight = one(p.size.w, p.size.d);
        let turned = one(p.size.d, p.size.w).filter(|_| p.turns);
        let best = match (straight, turned) {
            (Some(a), Some(b)) => a.max(b),
            (a, b) => a.or(b)?,
        };
        Some(best * share(p.size.h, space.h)?)
    }

    /// Does a product pass all filters, without the one called `skip`?
    fn passes(&self, p: &Product, f: &Filters, skip: &str) -> bool {
        let on = |id: &str| id != skip;
        let list = |id: &str, wanted: &[String], has: &dyn Fn(&str) -> bool| {
            !on(id) || wanted.is_empty() || wanted.iter().any(|w| has(w))
        };
        let range = |id: &str, r: Option<Range>, v: u32| {
            let v = f64::from(v);
            let r = r.filter(|_| on(id)).unwrap_or_default();
            r.from.is_none_or(|from| from <= v) && r.to.is_none_or(|to| v <= to)
        };
        let class = self.catalog.size_class(p.longest());
        list("category", &f.category, &|w| self.category(p) == w)
            && list("maker", &f.maker, &|w| p.maker == w)
            && list("colour", &f.colour, &|w| Self::has_colour(p, w))
            && list("material", &f.material, &|w| {
                p.materials.iter().any(|m| m == w)
            })
            && (!on("size_class") || f.size_class.is_empty() || f.size_class.contains(&class))
            && range("price", f.price, p.cheapest().price)
            && range("width", f.width, p.size.w)
            && range("depth", f.depth, p.size.d)
            && range("height", f.height, p.size.h)
            && f.fits.is_none_or(|s| self.fill(p, &s).is_some())
            && (!on("rating") || f.rating.is_none_or(|r| f64::from(p.rating10()) / 10.0 >= r))
            && (!on("sale") || !f.sale || p.cheapest().was.is_some())
            && (!on("in_stock") || !f.in_stock || self.in_stock(p))
            && (!on("is_new") || !f.is_new || p.is_new)
            && f.attributes.iter().all(|(id, wanted)| {
                list(id, wanted, &|w| {
                    p.attributes.get(id).is_some_and(|v| v.text() == w)
                })
            })
    }

    fn sorted(&self, q: &Query, mut found: Vec<usize>) -> Vec<usize> {
        let products = &self.catalog.products;
        let key = |i: usize| -> i64 {
            let p = &products[i];
            match q.sort {
                Sort::Best | Sort::Popular => -i64::from(self.units[i]),
                Sort::PriceUp => i64::from(p.cheapest().price),
                Sort::PriceDown => -i64::from(p.cheapest().price),
                Sort::Rating => -i64::from(p.rating10()),
                Sort::Newest => -i64::from(p.added),
                Sort::SmallFirst => i64::from(p.longest()),
                Sort::LargeFirst => -i64::from(p.longest()),
            }
        };
        let space = q.filters.fits.filter(|_| q.sort == Sort::Best);
        let fill = |i: usize| {
            let share = space.and_then(|s| self.fill(&products[i], &s));
            -((share.unwrap_or(0.0) * 1e6) as i64)
        };
        found.sort_by_key(|&i| {
            (
                !self.in_stock(&products[i]),
                fill(i),
                key(i),
                products[i].item,
            )
        });
        found
    }

    /// The counts of a facet, counted one by one.
    fn check_facet(&self, facet: &Facet, q: &Query, base: &[usize]) -> Result<(), TestCaseError> {
        let products = &self.catalog.products;
        let passing = base.iter().map(|&i| &products[i]);
        let within: Vec<&Product> = passing
            .filter(|p| self.passes(p, &q.filters, &facet.id))
            .collect();
        for v in &facet.values {
            let has = |p: &&&Product| match facet.id.as_str() {
                "category" => self.category(p) == v.id,
                "size_class" => self.catalog.size_class(p.longest()).to_string() == v.id,
                "colour" => Self::has_colour(p, &v.id),
                "maker" => p.maker == v.id,
                "material" => p.materials.contains(&v.id),
                "rating" => f64::from(p.rating10()) / 10.0 >= v.id.parse().unwrap(),
                "sale" => p.cheapest().was.is_some(),
                "in_stock" => self.in_stock(p),
                "is_new" => p.is_new,
                id => p.attributes.get(id).is_some_and(|a| a.text() == v.id),
            };
            let count = within.iter().filter(has).count();
            prop_assert_eq!(v.count as usize, count, "{} {}", &facet.id, &v.id);
        }
        if let Some(r) = facet.range.as_ref().filter(|_| facet.id == "price") {
            let prices = || within.iter().map(|p| p.cheapest().price);
            prop_assert_eq!(r.min, prices().min().unwrap_or(0));
            prop_assert_eq!(r.max, prices().max().unwrap_or(0));
            prop_assert_eq!(r.bars.iter().sum::<u32>() as usize, within.len());
            prop_assert_eq!(r.bars.len(), 16);
        }
        Ok(())
    }

    /// Which list facets and flags must be there.
    fn expected_facets(&self, q: &Query, base: &[usize]) -> Vec<&'static str> {
        let f = &q.filters;
        let mut out = Vec::new();
        let values = |id: &str, of: &dyn Fn(&Product) -> Vec<String>| {
            let products = base.iter().map(|&i| &self.catalog.products[i]);
            let within = products.filter(|p| self.passes(p, f, id));
            within.flat_map(of).collect::<BTreeSet<String>>().len()
        };
        let many = |id, on: bool, of: &dyn Fn(&Product) -> Vec<String>| on || values(id, of) >= 2;
        let yes = |b: bool| vec![b.to_string()];
        // A range without ends does not limit.
        let price = f.price.is_some_and(|r| r.from.or(r.to).is_some());
        let class = |p: &Product| vec![self.catalog.size_class(p.longest()).to_string()];
        let families = |p: &Product| p.colours.iter().map(|c| c.family.clone()).collect();
        for (id, there) in [
            (
                "category",
                many("category", !f.category.is_empty(), &|p| {
                    vec![self.category(p).into()]
                }),
            ),
            (
                "size_class",
                many("size_class", !f.size_class.is_empty(), &class),
            ),
            ("colour", many("colour", !f.colour.is_empty(), &families)),
            (
                "price",
                many("price", price, &|p| vec![p.cheapest().price.to_string()]),
            ),
            (
                "maker",
                many("maker", !f.maker.is_empty(), &|p| vec![p.maker.clone()]),
            ),
            (
                "material",
                many("material", !f.material.is_empty(), &|p| p.materials.clone()),
            ),
            (
                "sale",
                many("sale", f.sale, &|p| yes(p.cheapest().was.is_some())),
            ),
            (
                "in_stock",
                many("in_stock", f.in_stock, &|p| yes(self.in_stock(p))),
            ),
            ("is_new", many("is_new", f.is_new, &|p| yes(p.is_new))),
        ] {
            if there {
                out.push(id);
            }
        }
        out
    }
}

/// Filters that come from real products, so that many of them find something.
fn question(dice: &mut Dice, c: &Catalog) -> Query {
    let mut q = Query {
        per_page: 1 + dice.below(30) as u32,
        ..Query::default()
    };
    q.page = 1 + dice.below(4) as u32;
    q.sort = *dice.pick(&[
        Sort::Best,
        Sort::Best,
        Sort::Popular,
        Sort::PriceUp,
        Sort::PriceDown,
        Sort::Rating,
        Sort::Newest,
        Sort::SmallFirst,
        Sort::LargeFirst,
    ]);
    q.text = dice
        .pick(&["", "", "sofa", "lamp", "wood", "set", "under the"])
        .to_string();
    let near = dice.pick(&c.products).clone();
    let category = &c.categories[near.category];
    if dice.one_in(2) {
        q.department = Some(c.departments[category.department].id.clone());
    }
    let f = &mut q.filters;
    for _ in 0..dice.below(5) {
        // Often the same product, so that filters agree with each other.
        let p = if dice.one_in(3) {
            dice.pick(&c.products)
        } else {
            &near
        };
        let around = |v: u32, dice: &mut Dice| {
            let (low, high) = (f64::from(v) * 0.6, f64::from(v) * 1.5);
            Some(Range {
                from: dice.one_in(2).then_some(low),
                to: (!dice.one_in(3)).then_some(high),
            })
        };
        match dice.below(14) {
            0 => f.category.push(c.categories[p.category].id.clone()),
            1 => f.maker.push(p.maker.clone()),
            2 | 3 => f.colour.push(dice.pick(&p.colours).family.clone()),
            4 => f.material.extend(p.materials.first().cloned()),
            5 => f.size_class.push(c.size_class(p.longest())),
            6 => f.price = around(p.cheapest().price, dice),
            7 => f.width = around(p.size.w, dice),
            8 => f.height = around(p.size.h, dice),
            9 => {
                f.fits = Some(Space {
                    w: (!dice.one_in(3)).then_some(f64::from(p.size.w + 40)),
                    d: dice.one_in(2).then_some(f64::from(p.size.d + 90)),
                    h: dice.one_in(3).then_some(f64::from(p.size.h)),
                })
            }
            10 => f.rating = Some(*dice.pick(&[3.0, 4.0, 4.5])),
            11 => f.sale = true,
            12 => f.in_stock = true,
            _ => {
                if let Some((id, v)) = p.attributes.iter().next() {
                    f.attributes.entry(id.clone()).or_default().push(v.text());
                }
            }
        }
    }
    q
}

fn items(listing: &Listing) -> Vec<u32> {
    listing.cards.iter().map(|c| c.item).collect()
}

/// Everything that a text finds, in any order.
fn text_base(engine: &mut Engine, text: &str) -> Vec<u32> {
    let mut out = Vec::new();
    for page in 1.. {
        let q = Query {
            text: text.into(),
            per_page: 200,
            page,
            ..Query::default()
        };
        let listing = engine.browse(&q);
        out.extend(items(&listing));
        if page >= listing.pages {
            break;
        }
    }
    out
}

thread_local! {
    static STORE: RefCell<(Engine, Catalog)> = RefCell::new((store(), catalog()));
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(600))]
    #[test]
    fn matches_a_plain_filter_and_sort(seed in any::<u64>()) {
        STORE.with_borrow_mut(|(engine, catalog)| {
            let dice = &mut Dice(seed);
            // Prices and stock change now and then; every index has to follow.
            if dice.one_in(3) {
                let v = dice.below(catalog.variants.len());
                let count = dice.below(3) as u32;
                catalog.variants[v].stock = count;
                let sku = catalog.variants[v].sku.clone();
                engine.apply(Event::Stock { sku, count }).unwrap();

                let p = dice.below(catalog.products.len());
                let price = 100 * (1 + dice.below(2000) as u32);
                let was = dice.one_in(2).then_some(price + 1000);
                catalog.set_price(p as u32, price, was);
                let item = catalog.products[p].item;
                engine.apply(Event::Price { item, price, was }).unwrap();
            }
            let q = question(dice, catalog);
            let mut units = vec![0; catalog.products.len()];
            for p in catalog.past.iter().flat_map(|o| &o.products) {
                units[*p as usize] += 1;
            }
            let plain = Plain { catalog, units };
            let by_text = text_base(engine, &q.text);
            let base: Vec<usize> = (0..catalog.products.len())
                .filter(|&i| by_text.contains(&catalog.products[i].item))
                .filter(|&i| q.department.as_ref().is_none_or(|d| plain.department(&catalog.products[i]) == d))
                .collect();
            let passing = base.iter().copied().filter(|&i| plain.passes(&catalog.products[i], &q.filters, ""));
            let want = plain.sorted(&q, passing.collect());

            let got = engine.browse(&q);
            prop_assert_eq!(got.total as usize, want.len());
            let pages = want.len().div_ceil(q.per_page as usize).max(1);
            prop_assert_eq!(got.pages as usize, pages);
            let page = (q.page as usize).min(pages);
            prop_assert_eq!(got.page as usize, page);
            let shown = want.iter().skip((page - 1) * q.per_page as usize).take(q.per_page as usize);
            let shown: Vec<u32> = shown.map(|&i| catalog.products[i].item).collect();
            let words = q.text.split(' ').any(|w| !["", "under", "the"].contains(&w));
            if words && q.sort == Sort::Best {
                // The order comes from the match with the words. What is left:
                // the right products, and sold out ones last.
                let all = want.iter().map(|&i| catalog.products[i].item).collect::<Vec<_>>();
                prop_assert!(items(&got).iter().all(|i| all.contains(i)));
                prop_assert!(got.cards.is_sorted_by_key(|c| c.stock == Stock::Out));
                prop_assert_eq!(got.cards.len(), shown.len());
            } else {
                prop_assert_eq!(items(&got), shown);
            }
            for facet in &got.facets {
                plain.check_facet(facet, &q, &base)?;
            }
            let there: Vec<&str> = got.facets.iter().map(|f| f.id.as_str()).collect();
            let known = ["category", "size_class", "colour", "price", "maker", "material", "sale", "in_stock", "is_new"];
            let there: Vec<&str> = there.into_iter().filter(|id| known.contains(id)).collect();
            prop_assert_eq!(there, plain.expected_facets(&q, &base));
            if want.is_empty() {
                prop_assert!(got.rescue.len() <= 4 && got.near.len() <= 8);
                for r in &got.rescue {
                    prop_assert!(r.total > 0);
                    prop_assert_eq!(engine.browse(&r.query).total, r.total);
                }
            } else {
                prop_assert!(got.rescue.is_empty() && got.near.is_empty());
            }
            Ok(())
        })?;
    }
}

#[test]
fn a_limit_in_the_text_is_the_same_as_a_filter() {
    let mut engine = store();
    let mut ask = |text: &str, filters: Filters| {
        let q = Query {
            text: text.into(),
            filters,
            per_page: 200,
            ..Query::default()
        };
        items(&engine.browse(&q))
    };
    let to = |to| {
        Some(Range {
            from: None,
            to: Some(to),
        })
    };
    let price = Filters {
        price: to(6000.0),
        ..Filters::default()
    };
    let height = Filters {
        height: to(1000.0),
        ..Filters::default()
    };
    let sale = Filters {
        sale: true,
        ..Filters::default()
    };
    assert_eq!(
        ask("lamp under $60", Filters::default()),
        ask("lamp", price.clone())
    );
    assert_eq!(
        ask("lamp max 1 m high", Filters::default()),
        ask("lamp", height)
    );
    assert_eq!(ask("lamp on sale", Filters::default()), ask("lamp", sale));
    // Both together: the smaller range counts.
    assert_eq!(ask("lamp under $90", price.clone()), ask("lamp", price));
}

#[test]
fn a_filter_that_is_on_shows_in_its_facet() {
    let mut engine = store();
    // Many different numbers make a slider, but these two were picked one by one.
    let picked = vec!["4".to_string(), "18".to_string()];
    let mut filters = Filters::default();
    filters.attributes.insert("pieces".into(), picked.clone());
    let found = engine.browse(&Query {
        filters,
        ..Query::default()
    });
    let facet = found.facets.iter().find(|f| f.id == "pieces").unwrap();
    let on = facet.values.iter().filter(|v| v.on);
    assert_eq!(on.map(|v| v.id.clone()).collect::<Vec<_>>(), picked);
}

#[test]
fn similar_and_together() {
    let engine = store();
    let c = catalog();
    for p in &c.products {
        let r = engine.related(p.item).unwrap();
        assert!(r.together.len() <= 8 && r.similar.len() <= 12);
        assert!(
            r.together
                .iter()
                .chain(&r.similar)
                .all(|c| c.item != p.item)
        );
        let category = &c.categories[p.category].id;
        // The same category first.
        assert!(r.similar.is_sorted_by_key(|c| &c.category != category));
    }
    assert!(engine.related(1).is_err());
}

#[test]
fn an_own_review_counts_in_the_rating() {
    let mut engine = store();
    let c = catalog();
    let p = c.products.iter().find(|p| p.ratings == [0; 5]);
    let p = p.unwrap_or(&c.products[0]);
    let (n, sum) = (
        p.reviews(),
        (1..).zip(p.ratings).map(|(s, n)| s * n).sum::<u32>(),
    );
    let stars = |engine: &Engine| {
        let card = &engine.cards(&[p.item])[0];
        (card.rating, card.reviews)
    };
    let average = |sum: u32, n: u32| (f64::from(sum) * 10.0 / f64::from(n)).round() / 10.0;
    let before = stars(&engine);
    let review = |stars| Event::Review {
        item: p.item,
        stars,
        fit: "expected".into(),
        title: String::new(),
        text: String::new(),
        name: String::new(),
        at: 1_800_000_000_000,
    };
    engine.apply(review(1)).unwrap();
    assert_eq!(stars(&engine), (average(sum + 1, n + 1), n + 1));
    // A second review takes the place of the first one.
    engine.apply(review(5)).unwrap();
    let after = stars(&engine);
    assert_eq!(after, (average(sum + 5, n + 1), n + 1));
    let saved = engine.save();
    engine.load(&saved);
    assert_eq!(stars(&engine), after);
    engine.apply(Event::RemoveReview { item: p.item }).unwrap();
    assert_eq!(stars(&engine), before);
    engine.load(&saved);
    engine.load("");
    assert_eq!(stars(&engine), before);
}

#[test]
fn the_width_of_a_picture_reaches_card_and_line() {
    let mut engine = Engine::new(common::CATALOG).unwrap();
    let c = Catalog::from_json(common::CATALOG).unwrap();
    let p = c
        .products
        .iter()
        .find(|p| p.colours[0].photo.mm.is_some())
        .unwrap();
    let mm = p.colours[0].photo.mm;
    let card = &engine.cards(&[p.item])[0];
    assert_eq!(card.colours[0].photo.mm, mm);
    let v = &c.variants[p.first_variant as usize];
    let sku = v.sku.clone();
    engine
        .apply(Event::Stock {
            sku: sku.clone(),
            count: 5,
        })
        .unwrap();
    let shop = engine.apply(Event::Add { sku, qty: 1 }).unwrap();
    assert_eq!(shop.cart.lines[0].photo.mm, mm);
}
