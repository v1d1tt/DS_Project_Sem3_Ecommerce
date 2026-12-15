# PRD: Trie & True

A bookshop of myth and history where every feature runs on a data structure written by hand, and an X-ray panel shows that structure at work.

Owner: Vidit Arora. Written 2026-12-16. The owner gave a free hand for this upgrade ("decide everything, show me at the end"), so the choices below were made without an interview; each has a written reason so the owner can change it.

## Problem

The semester-3 project claimed to teach data structures, but it only called the C++ standard library, kept plain-text passwords, and lost every order on restart. A recruiter or a student could not see any data structure do anything.

## Users

1. **Reader (shopper):** finds a book, compares prices, fills a cart, checks out.
2. **Desk clerk (back office):** works the order queue, express orders first.
3. **Student or recruiter:** opens the X-ray on any action to see which structure ran, which nodes it touched and how many steps it took, and compares it with a naive version in the Lab.

## Goals

- Every store feature is backed by a hand-written structure in Rust, tested against a reference (the Rust standard library or a brute-force version) with property tests.
- The X-ray shows the real trace of the operation the user just did, not an animation made up in the browser.
- The live site works instantly for anyone: no sign-up, no server cold start, no cost.
- One command to run, test and build. CI checks every PR.

## Non-goals

- Real payments, real accounts, shipping. The shop is a demo and says so on every page.
- A multi-user server. Each visitor gets a private store in their own browser (see ADR 0001).

## Features and the structure behind each

| # | Feature | Structure (hand-written) | Reference it is tested against |
|---|---|---|---|
| 2 | Search as you type over titles, authors and cultures | Trie with ranked completions | Linear scan with `starts_with` |
| 3 | Sort by price, price range filter, "cheaper than N% of the shop" | AVL tree with subtree sizes (order-statistic tree) | `BTreeMap` + sort |
| 4 | Recently viewed books, fast book pages | LRU cache (hash map + doubly linked list in an arena) | `VecDeque` model |
| 4 | Cart with undo and redo | Two stacks of cart commands | Replaying the command list |
| 5 | Order desk: express first, then oldest first | Binary min-heap with a stable sequence number | `BinaryHeap` + sort |
| 5 | Order history, newest on top | Stack | `Vec` |
| 6 | "Readers also bought" | Weighted undirected graph (adjacency lists) | Pair counting by brute force |
| 6 | Bestsellers | Top-k with a size-k heap | Full sort |
| 7 | Lab | Benchmarks of each structure against its naive version, run live in the browser | n/a |

Every operation returns a `Trace` (steps with node ids and actions) and an operation count, which the X-ray draws.

## Data

`catalog/books.json`: about 180 real public-domain works (epics, sagas, histories) from more than 15 cultures, with the English edition and its year (all before 1929). Price, format and stock are made up by a seeded script and are labelled as demo data. Covers are drawn as typography in SVG, so the repo has no third-party images. The Lab also uses a generated catalog of up to 100,000 synthetic titles, labelled as synthetic.

## Stack

```
Part: core language
AI default: TypeScript everywhere
Options: TypeScript | Rust | C++ (old)
Pick: Rust (stable 1.100, edition 2024)
Reason: Data structures with ownership rules (arena indices instead of pointers) teach more than in a garbage-collected language. Fills the owner's Rust gap.
Ledger: no project uses Rust yet.

Part: runtime of the core
AI default: a Node or Python API server
Options: server (Axum) | WebAssembly in the browser | both
Pick: WebAssembly in a Web Worker, built with wasm-bindgen 0.2.130 (ADR 0001)
Reason: Instant demo with no host account, no cold start and no running cost; the X-ray can trace every step without network calls. The engine crate stays pure Rust and could be put behind a server later.
Ledger: Shrinkr used C++ to WASM (Emscripten); this one uses the Rust toolchain.

Part: frontend framework
AI default: React / Next.js
Options: React | Vue 3 | Lit | Angular
Pick: Vue 3.5 with `<script setup>` and TypeScript, Vite 8, Vue Router 5
Reason: Not used in the portfolio yet (Svelte, Solid and plain TS are). Single-file components keep a diagram's template, logic and style in one place.
Ledger: none.

Part: styling
AI default: Tailwind + shadcn/ui
Options: Tailwind | plain CSS with custom properties | UnoCSS
Pick: plain CSS with custom properties, nesting and OKLCH colours, scoped per component
Reason: The owner can read every rule; the look is hand-made, not a component kit.
Ledger: Talent-Bridge and Shrinkr also use plain CSS.

Part: persistence
AI default: a hosted database
Options: hosted Postgres | IndexedDB snapshot | IndexedDB event log
Pick: IndexedDB event log (idb-keyval 6.3), replayed into the engine on load (ADR 0002)
Reason: Replaying a log into in-memory structures is how databases rebuild indexes; it shows that idea and needs no server.
Ledger: Sports Insight Bot used IndexedDB as a snapshot store.

Part: host
AI default: Vercel
Options: Vercel | Cloudflare Pages | GitHub Pages
Pick: Vercel static deploy (owner's Hobby team is signed in)
Reason: A static site needs no server; Vercel gives a preview per PR. Cloudflare and GitHub Pages would need new setup by the owner.
Ledger: Sports Insight Bot.

Part: tests
AI default: Jest
Options: cargo test + proptest + criterion | Vitest | Playwright
Pick: all of: proptest 1.12 (differential property tests), criterion 0.8 (benchmarks), Vitest 5.1, Playwright 1.66
Reason: Property tests against a reference are the right proof for a data structure; Playwright checks the real page.
Ledger: Vitest and Playwright are in other projects; proptest and criterion are new.

Part: lint and format
AI default: ESLint + Prettier
Options: ESLint | oxlint | Biome
Pick: rustfmt + clippy (deny warnings); oxlint 1.98 + vue-tsc for the web app
Reason: oxlint is fast and needs almost no config.
Ledger: none.
```

## Security

There is no server and no account, so the endpoint table is replaced by a browser threat table in `docs/security/browser.md`: user text is rendered as text only, a strict Content-Security-Policy (no inline scripts, `wasm-unsafe-eval` only), no third-party requests, and input limits enforced in the engine (quantities, text length, event log size).

## Slices

1. Walking skeleton: engine crate, WASM build, Vue page that shows the catalog size from the engine, CI, Vercel deploy.
2. Shelf and search: catalog grid with typographic covers, trie search as you type, X-ray of the trie path.
3. Price tree: sort and price range with the AVL tree, rank text, X-ray of the tree and its rotations.
4. Book page and cart: LRU recently viewed, cart with undo/redo stacks, event log in IndexedDB.
5. Checkout and order desk: express-first heap, history stack, simulated shoppers.
6. Recommendations: co-purchase graph and top-k bestsellers.
7. Lab: live benchmarks against naive versions, criterion results in the docs.

Then: state-machine pass, architecture pass, review (code, security, edge cases), UI pass, demo video and finish.

## Merge policy

The owner granted merge rights for this project (free-hand brief, 2026-12-16). Each slice is a branch and a PR into `main`, merged automatically when the required CI check passes.
