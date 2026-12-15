//! Each hand-written structure against its naive version, at 10,000 items.
//!
//! These are the same pairs the Lab page races (`engine::lab`). The data is
//! built outside the timed part; only the batch of operations is measured.
//! Run with `cargo bench -p engine`. CI does not run benches.

use criterion::{BatchSize, Criterion, criterion_group, criterion_main};
use engine::lab::{
    BoughtTogether, LruAccess, OrderQueue, PriceRange, Race, TopK, TriePrefix, Undo,
};
use engine::trace::Count;
use std::hint::black_box;

const N: u32 = 10_000;
const SEED: u64 = 2024;

fn pair<R: Race>(c: &mut Criterion) {
    let mut group = c.benchmark_group(R::KIND);
    group.bench_function("ours", |b| {
        b.iter_batched_ref(
            || R::new(N, SEED),
            |r| black_box(r.ours(&mut Count::default())),
            BatchSize::LargeInput,
        )
    });
    group.bench_function("naive", |b| {
        b.iter_batched_ref(
            || R::new(N, SEED),
            |r| black_box(r.naive(&mut 0)),
            BatchSize::LargeInput,
        )
    });
    group.finish();
}

fn all(c: &mut Criterion) {
    pair::<TriePrefix>(c);
    pair::<PriceRange>(c);
    pair::<LruAccess>(c);
    pair::<Undo>(c);
    pair::<OrderQueue>(c);
    pair::<BoughtTogether>(c);
    pair::<TopK>(c);
}

criterion_group!(benches, all);
criterion_main!(benches);
