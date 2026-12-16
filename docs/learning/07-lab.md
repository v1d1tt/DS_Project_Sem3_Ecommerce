# Slice 07: the Lab

## What was built

A `/lab` page that races each hand-written structure against its naive version, live, in the engine worker. You pick a data size (1,000, 10,000 or 100,000 synthetic items) and press "Run all" or "Run" on one row. Each row shows steps and time for both sides, the speed-up, whether both sides gave the same answer, and a small SVG bar chart of the steps on a log scale. The same seven pairs are benchmarked with criterion; the medians are in `docs/benchmarks.md`.

The seven pairs: trie prefix search vs scanning every word, price tree range vs filter and sort, LRU cache vs a deque searched one by one, undo history vs replaying every command, order queue (min-heap) vs a sorted list, co-purchase graph vs counting over all baskets, top ten with a size-k heap vs a full sort.

## How it flows

1. `web/src/pages/LabPage.vue` calls `engine().call("race", kind, n)`. The call goes to a worker of the Lab's own (`labEngine()` in `client.ts`), made when the page first races and stopped when the visitor leaves, so the page stays responsive and shop calls never wait behind a long race. The client gives `race` a 120 s limit instead of 10 s (`LONG_METHODS` in `client.ts`) because 100,000 items can take a few seconds in WebAssembly. "Run all" runs the rows one after the other, so each result shows as soon as it is ready and the races do not disturb each other's timing.
2. `engine-wasm/src/lib.rs` `Engine::race()` builds a clock from `performance.now()` (falling back to `Date.now()`) and calls `engine::lab::race(kind, n, seed, clock)`. The seed is fixed, so a size always races the same data.
3. `engine/src/lab.rs` `race()` rejects any size other than the three, then `run::<R>()` builds the data for pair `R` (not timed), runs the batch on the structure with a `Count` tracer, then runs it on the naive version with a plain step counter, timing each with the clock.
4. Data comes from `engine/src/lab_data.rs`: a seeded xorshift generator and titles made of invented two-letter syllables. It is all labelled synthetic.
5. Each side feeds every answer into a `Digest` (a small FNV hash). `same_answer` is "the two digests are equal", so the check covers every operation of the batch and costs about the same on both sides.
6. The result goes back as `RaceResult` (mirrored in `protocol.ts`), is shown in the table, and is also sent to the X-ray with `record()`. A race has millions of steps, too many to keep, so `XrayRun` got an optional `stepCount` and the panel uses `stepsOf(run)`.

## Design choices

- **The engine never reads the clock.** `std::time::Instant` panics in WebAssembly. `race` takes `now: impl Fn() -> f64`; the bridge passes `performance.now()`, tests pass an `Instant`, and a test with a fixed clock and one with a backwards clock check the arithmetic.
- **One `Race` trait, three users.** `new` (build data), `ours`, `naive`. The Lab, the unit tests and the criterion benches all use it, so they cannot drift apart.
- **Build time is not counted.** The shop builds each structure once and then asks many questions, so the batch is the fair thing to time. The page says so.
- **Steps are counted the same way on both sides.** The structure uses `Count`; the naive side adds one per element looked at, per comparison in a sort (a counting comparator), and per element moved by a shift. This makes the step column independent of the machine; the time column is not.
- **Fair naive versions.** The sorted list keeps the next order at the end so popping is cheap; the deque removes from the shorter side; counting over baskets uses a `BTreeMap` (a `HashMap` made the sort-step count change from run to run, which a test caught).
- **Honest limit on top-k.** `top_k` only traces "offer" and the decision per item (two steps per item); the sifts inside its heap are not traced. So its step ratio is smaller than the time ratio looks. The explanation line on the row says what its steps count.
- **Sizes are rejected, not clamped.** Anything but 1,000, 10,000 or 100,000 is an error (`size must be ...`), and the page falls back to 1,000 for a bad `?size=` in the URL.

## Tests

- Rust unit tests: every kind at n = 1,000 gives `same_answer` and `ours.steps < naive.steps` (it holds for all seven, no exception by design); the gap grows from 1,000 to 10,000 for five kinds; same seed gives the same steps; bad kind and bad sizes are errors; step counts of the undo pair are checked by hand (3 per undo, and 999 + 998 + ... replayed); the generator is deterministic and in range.
- Property test (proptest): for random seeds, both sides of every race agree.
- An ignored test runs all kinds at 100,000 (`cargo test --release -p engine -- --ignored largest --nocapture`).
- vitest: the client gives `race` more time than other calls.
- Playwright (`e2e/lab.spec.ts`): run all at 1,000 shows seven "same answer" cells and numeric speed-ups above 1, the chart axis and the X-ray; one row at 10,000 with the size kept in the URL across a reload; a hostile `?size=` falls back to 1,000; at 375 px the page does not scroll sideways and the table scrolls inside its own box.
- Benches (`cargo bench -p engine --bench structures`) are compiled by `clippy --all-targets` but not run in CI.

## Interview questions

**Why count steps if you also measure time?**
Time depends on the machine, the browser and the clock resolution (browsers round `performance.now()` on purpose). Steps are the same everywhere, so they show the growth in cost; time shows what that growth feels like.

**Why does the speed-up grow as n grows?**
The structure's cost per operation grows like log n or stays flat, while the naive version's grows like n. The ratio is roughly n over log n, so each ten times more data widens the gap. The test `the_gap_grows_with_size` checks this.

**How do you know both sides computed the same thing?**
Each answer is fed into a hash in order. If any query returned a different list, the final hashes differ and the row shows "different!". A property test runs this check on random seeds.
