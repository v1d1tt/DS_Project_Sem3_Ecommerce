# Benchmarks

Each hand-written structure against the naive version it replaces, on synthetic data of 10,000 items (see `engine/src/lab_data.rs`; the data is made up by a seeded generator). The same pairs run live in the browser on the Lab page, at 1,000, 10,000 and 100,000 items.

- Machine: Apple M5 (macOS), `rustc 1.100.1`, release profile (`opt-level = 3`, LTO)
- Date: 2026-12-16
- Command: `cargo bench -p engine --bench structures -- --warm-up-time 1 --measurement-time 3 --sample-size 30`
- Tool: criterion 0.8.2. The numbers are the median time for one batch of operations. The data is built before the timed part (`iter_batched_ref`), so only the batch is measured.

| Pair | Batch | Ours (median) | Naive (median) | Faster by |
| --- | --- | --- | --- | --- |
| Trie prefix search vs scan of all words | 100 prefix queries | 36.1 µs | 3,996 µs | 111× |
| Price tree range vs filter and sort | 100 price windows | 80.2 µs | 481 µs | 6.0× |
| LRU cache vs deque with linear search | 2,000 reads | 74.2 µs | 3,485 µs | 47× |
| Undo history vs replaying every command | 100 undos | 0.52 µs | 317 µs | 608× |
| Order queue (min-heap) vs sorted list insert | 1,000 pushes, 1,000 pops | 40.0 µs | 408 µs | 10× |
| Bought together (graph) vs counting over all baskets | 50 questions | 55.1 µs | 3,685 µs | 67× |
| Top 10 (size-k heap) vs full sort | 10 runs | 61.1 µs | 1,525 µs | 25× |

Reading the table:

- The price range gap is the smallest because each query returns about 1% of the books (100 at this size), so both sides must produce and hand over that many results; the tree only saves the scan and the sort.
- The undo batch is tiny for the history because one undo pops one command; the naive version replays about 10,000.
- These are wall-clock numbers from one machine. The Lab page shows step counts too, which do not depend on the machine.

Benches are not part of CI. `cargo clippy --all-targets` compiles them, so they cannot rot.
