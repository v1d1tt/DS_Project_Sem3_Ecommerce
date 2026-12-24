//! How fast the store answers, with the real catalogue and with 100,000 made-up
//! products. Run: `cargo bench -p engine`.

use criterion::{BenchmarkId, Criterion, criterion_group, criterion_main};
use engine::Engine;
use engine::bits::Bits;
use engine::catalog::Catalog;
use engine::facets::facets;
use engine::filters::{Limits, sets};
use engine::index::Index;
use engine::types::{Event, Filters, Query, Range};
use serde_json::{Value, json};
use std::hint::black_box;

const REAL: &str = include_str!("../tests/data/catalog.json");

/// Words for names that nobody sells.
const WORDS: [&str; 16] = [
    "Aldren", "Bristow", "Calder", "Dorrit", "Elmsley", "Farrow", "Garnet", "Hollin", "Isley",
    "Jasper", "Kelso", "Lorne", "Maddox", "Norwell", "Oakham", "Penrose",
];

/// The real products again and again, each with another name, price and size.
fn made_up(count: usize) -> String {
    let mut file: Value = serde_json::from_str(REAL).unwrap();
    let real = file["products"].as_array().unwrap().clone();
    let products = (0..count).map(|i| {
        let mut p = real[i % real.len()].clone();
        let mix = i.wrapping_mul(2_654_435_761) >> 7;
        p["item"] = json!(1_000_000 + i);
        p["slug"] = json!(format!("p-{i}"));
        let name = p["name"].as_str().unwrap();
        p["name"] = json!(format!(
            "{} {} {name}",
            WORDS[mix % 16],
            WORDS[mix / 16 % 16]
        ));
        p["price"] = json!(500 + mix % 200_000);
        p["was"] = Value::Null;
        for side in ["w", "d", "h"] {
            let old = p["size"][side].as_u64().unwrap();
            p["size"][side] = json!(old * (80 + mix as u64 % 40) / 100 + 1);
        }
        p
    });
    file["products"] = products.collect();
    file.to_string()
}

/// Every question has another key, so the cache of listings never has the answer.
struct Fresh(usize);

impl Fresh {
    fn ask(&mut self, q: &Query) -> Query {
        self.0 = (self.0 + 1) % 64;
        Query {
            text: q.text.clone() + &" ".repeat(self.0),
            ..q.clone()
        }
    }
}

fn questions() -> Vec<(&'static str, Query)> {
    let text = |text: &str| Query {
        text: text.into(),
        ..Query::default()
    };
    let filters = Filters {
        colour: vec!["black".into(), "white".into()],
        price: Some(Range {
            from: Some(2000.0),
            to: Some(60_000.0),
        }),
        width: Some(Range {
            from: None,
            to: Some(900.0),
        }),
        in_stock: true,
        ..Filters::default()
    };
    vec![
        ("browse: everything", Query::default()),
        (
            "browse: four filters",
            Query {
                filters,
                department: Some("decor".into()),
                ..Query::default()
            },
        ),
        ("browse: one word", text("lamp")),
        (
            "browse: words and limits",
            text("black table lamp under $90 max 60 cm high"),
        ),
        ("browse: typing mistake", text("sneekers for women")),
        ("browse: nothing found", text("kettle under $1")),
    ]
}

fn store(c: &mut Criterion) {
    for (name, json) in [("330", REAL.to_string()), ("100000", made_up(100_000))] {
        let mut engine = Engine::new(&json).unwrap();
        let mut group = c.benchmark_group("store");
        group.sample_size(20);
        for (what, q) in questions() {
            let mut fresh = Fresh(0);
            group.bench_function(BenchmarkId::new(what, name), |b| {
                b.iter(|| engine.browse(black_box(&fresh.ask(&q))));
            });
        }
        let q = Query::default();
        group.bench_function(
            BenchmarkId::new("browse: again, from the cache", name),
            |b| {
                b.iter(|| engine.browse(black_box(&q)));
            },
        );
        for text in ["s", "table l", "hedphones"] {
            group.bench_function(BenchmarkId::new(format!("suggest: {text}"), name), |b| {
                b.iter(|| engine.suggest(black_box(text), None));
            });
        }
        let catalog = Catalog::from_json(&json).unwrap();
        let index = Index::new(&catalog);
        let limits = Limits {
            filters: Filters {
                colour: vec!["black".into()],
                in_stock: true,
                ..Filters::default()
            },
            ..Limits::default()
        };
        let sets = sets(&catalog, &index, Bits::all(index.size), &limits);
        group.bench_function(BenchmarkId::new("facets", name), |b| {
            b.iter(|| facets(&catalog, &index, black_box(&sets), &limits));
        });
        let item = catalog.products[0].item;
        let mut price = 1000;
        group.bench_function(BenchmarkId::new("a new price", name), |b| {
            b.iter(|| {
                price = 1000 + (price + 7) % 5000;
                engine.apply(Event::Price {
                    item,
                    price,
                    was: None,
                })
            });
        });
        group.finish();
    }
}

criterion_group!(benches, store);
criterion_main!(benches);
