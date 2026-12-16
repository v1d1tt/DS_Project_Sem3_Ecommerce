# Trie & True

A demo bookshop of myth and history where every feature runs on a data structure written by hand in Rust, and an X-ray panel shows that structure at work.

Live: **https://trie-and-true.vercel.app**

The Rust engine is compiled to WebAssembly and runs in a Web Worker in your browser. There is no server: your cart and orders stay in your browser.

> This repo started as a semester-3 data structures project in C++ (kept at the tag [`v0-cpp`](../../tree/v0-cpp)). This version rewrites it so the structures are real, tested and visible. See [docs/AUDIT.md](docs/AUDIT.md).

## Status

| Slice | What it adds | State |
|---|---|---|
| 01 | Walking skeleton: Rust engine in WASM, Vue page, CI, Vercel | done |
| 02 | Shelf with typographic covers; search as you type on a trie, inline completion, X-ray of the walk | done |
| 03 | Price tree: sort by price and a price range on an AVL order-statistic tree, "41st to 103rd cheapest" text, X-ray of the tree | done |
| 04 | Book page, recently viewed (LRU), cart with undo and redo (two stacks), event log in IndexedDB replayed on load | done |
| 05 | Checkout and order desk: express then oldest first in a binary min-heap, served stack, simulated shoppers, heap X-ray | done |
| 06 | Readers also bought on a weighted co-purchase graph (adjacency lists), bestsellers by a size-k heap, neighbourhood X-ray | done |
| 07 | Lab: seven structures race their naive versions live in the browser, with step counts, timings and criterion results in `docs/benchmarks.md` | done |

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
| `docs/` | PRD, ADRs, learning notes, audit |

## Stack

Rust 1.100 (edition 2024), wasm-bindgen 0.2.130, Vue 3.5, Vue Router 5, Vite 8, TypeScript, plain CSS; proptest, Vitest, Playwright; GitHub Actions; Vercel. Reasons for each choice: [docs/PRD.md](docs/PRD.md#stack).

## License

Apache License 2.0, see [LICENSE](LICENSE). Copyright 2026 Vidit Arora.

The original C++ project at the tag `v0-cpp` was written with a classmate and is not part of this license; none of its code is used here. The book data in `catalog/books.json` lists public-domain editions; titles, blurbs and tags are written for this project. Fonts: Source Serif 4 and JetBrains Mono, both under the SIL Open Font License, served from the site itself.
