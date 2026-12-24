# Benchmarks

How long the store takes for one answer, with the real catalogue (330 products) and with 100,000 made-up products. The made-up ones are the real products again and again, each with another name, price and size.

- Machine: Apple M5 (macOS), `rustc 1.100.1`, release profile (`opt-level = "s"`, LTO)
- Date: 2026-12-25
- Command: `cargo bench -p engine --bench store -- --warm-up-time 0.5 --measurement-time 2`
- Tool: criterion 0.8.2, 20 samples. The numbers are criterion's middle estimate for one call.

| Question | 330 products | 100,000 products |
| --- | --- | --- |
| Browse: everything | 57 µs | 1.28 ms |
| Browse: a department and four filters | 21 µs | 1.73 ms |
| Browse: "lamp" | 47 µs | 1.28 ms |
| Browse: "black table lamp under $90 max 60 cm high" | 45 µs | 1.76 ms |
| Browse: "sneekers for women" | 79 µs | 1.29 ms |
| Browse: "kettle under $1" (nothing found, with help) | 34 µs | 1.89 ms |
| Browse: the same question again | 16 µs | 17 µs |
| Suggest: "s" | 157 µs | 3.85 ms |
| Suggest: "table l" | 236 µs | 5.57 ms |
| Suggest: "hedphones" | 120 µs | 1.74 ms |
| All facet counts of one list | 16 µs | 0.88 ms |
| A new price | 0.25 µs | 0.38 µs |

Reading the table:

- A browse gives the cards, all facet counts, the readings and the help in one call.
- 300 times more products take about 15 to 80 times longer, because much of the work does not depend on the size of the catalogue: making the cards, and reading the text.
- "The same question again" comes from the cache. All other browse rows ask with another text each time, so the cache never has the answer.
- A new price moves one key in a tree. It does not build the index again.

In WebAssembly, measured in Node on the same machine with the real catalogue, and with the values passed to JavaScript: 25 ms to open the store, 0.20 ms to browse everything, 0.06 ms to browse "sofa", 0.16 ms to suggest. These are the middle values of 300 calls; opening was measured three times.

Benches are not part of CI. `cargo clippy --all-targets` compiles them, so they cannot rot.
