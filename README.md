# Trie & True

A demo bookshop of myth and history where every feature runs on a data structure written by hand in Rust, and an X-ray panel shows that structure at work.

Live: **https://trie-and-true.vercel.app**

[![Demo video: search, undo and the Lab](docs/media/poster.jpg)](https://github.com/v1d1tt/DS_Project_Sem3_Ecommerce/releases/download/v0.1.0/trie-and-true.mp4)

The Rust engine is compiled to WebAssembly and runs in a Web Worker in your browser. There is no server: your cart and orders stay in your browser.

> This repo started as a semester-3 data structures project in C++ (kept at the tag [`v0-cpp`](../../tree/v0-cpp)). This version rewrites it so the structures are real, tested and visible. See [docs/AUDIT.md](docs/AUDIT.md).

## Features

Version 0.1.0 is released. Every feature below runs on a structure written by hand in `engine/src/`, and each one has a property test against a simple reference.

| Feature | Structure | What the X-ray shows |
|---|---|---|
| Search as you type, with inline completion | Trie | The walk letter by letter, against a scan of every word |
| Sort by price, price range, "9th to 83rd cheapest" | AVL order-statistic tree | The part of the tree the range touched, against filter-then-sort |
| Recently viewed | LRU cache (hash map + linked list) | Which slot moved to the front and which fell out |
| Cart with undo and redo | Two stacks | Both stacks after each change |
| Order desk: express first, then oldest | Binary min-heap | The heap as an array and a tree, with the sift path |
| Readers also bought | Weighted co-purchase graph | The book's neighbourhood and edge weights |
| Bestsellers | Size-k heap | Top-k against a full sort |
| The Lab | All of the above | Each structure racing its naive version on up to 100,000 items, with "same answer" checks |

Your cart, orders and recently viewed books are an event log in IndexedDB, replayed into the engine on every load. There is no server and no account; nothing is charged.

| | |
|---|---|
| ![Book page with the LRU X-ray](docs/media/book.png) | ![Cart with the undo stacks](docs/media/cart.png) |
| ![Order desk with the heap X-ray](docs/media/desk.png) | ![The Lab](docs/media/lab.png) |

## How it is checked

- Rust: unit tests and proptests for every structure, clippy with warnings as errors, `cargo audit`.
- Web: Vitest for the worker client, event log and page logic; Playwright on the production build under the production Content-Security-Policy, at phone and desktop widths, failing on any console error.
- CI runs all of it on every pull request; `main` only takes merges with a green check. Benchmarks: [docs/benchmarks.md](docs/benchmarks.md). Threat table: [docs/security/browser.md](docs/security/browser.md). State machines: [docs/state-machines.md](docs/state-machines.md).

## Run it

Needs Node 24+, [rustup](https://rustup.rs) and `curl`. The Rust version comes from `rust-toolchain.toml`.

```bash
npm run setup   # pinned wasm-bindgen CLI, npm packages, Playwright's Chromium
npm run dev     # builds the engine to WASM, then serves http://localhost:5173
```

| Command | Does |
|---|---|
| `npm run check` | Rust format, clippy, Rust tests, web lint and type check, web unit tests |
| `npm run e2e` | Playwright against the production build, under the production CSP |
| `npm run build` | Production build into `dist/` |

## Layout

| Path | What |
|---|---|
| `engine/` | The store engine: catalog and every data structure, with traces. Pure Rust. |
| `engine-wasm/` | wasm-bindgen bridge, the only crate that knows about JavaScript |
| `web/` | Vue 3 app; `web/src/engine/` talks to the worker |
| `catalog/books.json` | Real public-domain works and their English editions |
| `docs/` | PRD, ADRs, learning notes (one per slice), audit, benchmarks, security, state machines |

## Stack

Rust 1.100 (edition 2024), wasm-bindgen 0.2.130, Vue 3.5, Vue Router 5, Vite 8, TypeScript, plain CSS; proptest, Vitest, Playwright; GitHub Actions; Vercel. Reasons for each choice: [docs/PRD.md](docs/PRD.md#stack).

## License

Apache License 2.0, see [LICENSE](LICENSE). Copyright 2026 Vidit Arora.

The original C++ project at the tag `v0-cpp` was written with a classmate and is not part of this license; none of its code is used here. The book data in `catalog/books.json` lists public-domain editions; titles, blurbs and tags are written for this project. Fonts: Source Serif 4 and JetBrains Mono, both under the SIL Open Font License, served from the site itself.
