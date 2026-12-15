# Slice 01: walking skeleton

## What was built

The thinnest path through every layer: the catalog JSON is compiled into a Rust engine, the engine is compiled to WebAssembly, a Web Worker loads it, and a Vue page asks it for the number of books and cultures. CI runs every check on each PR, and Vercel serves the built site.

## How a request flows

1. `web/src/pages/ShelfPage.vue` calls `engine().call("stats")`.
2. `web/src/engine/client.ts` gives the call an id, posts `{ id, method, args }` to the worker and returns a promise. The promise rejects after 10 s if no answer comes (a frozen worker must not leave a spinner forever).
3. `web/src/engine/worker.ts` waits for the WASM module (`init()`), calls `engine.stats()` and posts back `{ id, ok, value, ms }`. `ms` is measured inside the worker, so it is engine time only.
4. `engine-wasm/src/lib.rs` (`Engine::stats`) asks the engine and converts the Rust struct to a JS object with serde-wasm-bindgen.
5. `engine/src/catalog.rs` parsed `catalog/books.json` (embedded with `include_str!`) when the engine was created. Prices, formats and page counts are derived from the book id with FNV-1a, so every build shows the same demo numbers.
6. `engine/src/trace.rs` defines `Tracer`: structures report each step to it. `Trace` keeps the steps for the X-ray; `Count` only counts, and never builds a label (the label is a closure), so benchmarks pay almost nothing for tracing.

## Why each tool

| Tool | Version | Why |
|---|---|---|
| Rust | 1.100.1, edition 2024 | Pinned in `rust-toolchain.toml`, so CI, Vercel and every clone use the same compiler. |
| wasm-bindgen + CLI | 0.2.130 (exact pin) | Generates the JS glue. The CLI must match the crate version exactly; `scripts/install-wasm-bindgen.sh` downloads that release and checks its SHA-256. wasm-pack was not used: one less tool, and the build is a 30-line script. |
| serde-wasm-bindgen | 0.6.5 | Converts Rust structs straight to JS objects, no JSON string in between. |
| Vue | 3.5.47 | Single-file components; not used yet in the portfolio. |
| Vite | 8.4.4 | Bundles the worker and the `.wasm` file (`new URL(..., import.meta.url)`). |
| TypeScript | 6.0.3 | TypeScript 7 is out, but `vue-tsc` 3.4 still needs the JavaScript compiler API that 7 removed. |
| oxlint | 1.98 | Fast lint with no config. |
| Playwright | 1.66 | Runs against `vite preview`, which sends the same security headers as `vercel.json`, so the tests see the real CSP. |

## Interview questions

**Why run the engine in a Web Worker instead of on the main thread?**
A long operation (replaying a big event log, a Lab benchmark) would freeze the page. In a worker the UI keeps animating, and the X-ray timing measures only engine work.

**Why does the client need request ids?**
Messages to a worker are asynchronous. Two calls can be in flight; the reply carries the id, so each promise gets its own answer even if replies come back in a different order (there is a test for that).

**Why derive demo prices from a hash of the id instead of random numbers?**
Determinism. Tests, screenshots and the live site all show the same prices, and a bug report that mentions a price can be reproduced.
