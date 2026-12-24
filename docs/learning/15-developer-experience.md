# Slice 15: developer experience

## What the visitor gets

The visitor sees nothing of this. A developer gets a store that starts with one command and needs only Node 24. Mistakes in product files are named at once.

## How it flows

The commands:

| Command | What it does |
| --- | --- |
| `npm start` | Installs what is missing and starts the store at http://localhost:5173 |
| `npm run dev` | Vite alone. A change in a component, a style, a product file or the Rust engine shows without a manual reload |
| `npm run new:product` | Asks for name, category, price, size and a photo, and adds the product |
| `npm run check` | Runs all checks at the same time. It says when Rust is missing and goes on |
| `npm run metrics` | Measures the numbers of `docs/metrics.md` |

The workbench. `/workbench` is a page in development that shows each component in each state. The states of a component stand in a states file next to it.

A wrong product file:

1. Set `"was": 300` in the file of the Edgeware low armchair, where the price is 389.
2. `scripts/catalog/vite.ts` sees the change and calls `buildCatalog` in `scripts/catalog/build.ts`.
3. `scripts/catalog/read.ts` `readCatalog` checks each file against `catalog/schema/product.schema.json` and against the shop rules.
4. The terminal and the page show the file name and '"was" (300) must be higher than the price (389)'.
5. With no problem, the plugin writes the files of `web/src/generated` and the page reloads.

A change in the engine:

1. A type that the page sees changes in `engine/src/types.rs`.
2. `npm run engine` runs `scripts/engine/build.ts`. `engine/examples/types.rs` writes `web/src/engine/types.ts` with ts-rs.
3. It builds the WebAssembly into `web/src/engine/pkg`, which is part of the repository.
4. It writes a fingerprint of the Rust files to `web/src/engine/pkg/made-from.txt`.
5. If someone forgets step 2, `npm run engine -- --check` says 'The Rust code changed after the last engine build.'

Catalogue in the editor. `.vscode/settings.json` connects the JSON schema to the product files, so VS Code completes the fields and marks mistakes while typing.

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| Built engine in git (720 KB, 219 KB with brotli) | Build on the host, or an npm package | Page work needs only Node, and there is no second release |
| Types from Rust with ts-rs 12.0.1 | Write them twice | One place for each type |
| Schema checked with Ajv 8.20.0, plus shop rules in TypeScript 6.0.3 | A database with a form | Product files are easy to read and to review in git |
| wasm-bindgen pinned to 0.2.130, Rust to 1.100.1 | Latest versions | The command tool and the crate must have the same version |
| A Vite 8.4.4 plugin | A second watch process | One terminal, and errors on the page |

## What went wrong

- 258 lines of types were written by hand twice, in Rust and in TypeScript. They are now generated.
- A script hid a certificate error with a bare `except` that returned nothing. The error was silent.
- A comma too many in `catalog/store.json` stopped the dev server, because the error came from a timer. `buildCatalog` now gives it back as a problem.
- On a fresh clone, the first product page said 'This page is not here'. Vite lists the files of `web/public` before it starts, and the plugin wrote the product files after that. They are now written first.
- `npm run new:product` read the photo after the last question. A wrong photo cost all answers and left a copy behind. It now checks the photo at once, and a stop clears all that it made.
- The Rust job took 131 s. Cargo runs one build at a time in one folder, so checks and the engine build are now two jobs with a cache each. The old cache also took the one before it along, and grew from 136 to 417 MB.

## Interview questions

**Is it good practice to put a built file in git?**
It has a cost: binary files make the history grow and can get stale. The fingerprint check in CI covers the second point, and a size limit of 260 KB with gzip stops growth. A larger team should build it in CI and publish it as a package.

**Why is `Cargo.lock` not in the fingerprint?**
A new version of a test tool changes `Cargo.lock` but not the engine. The cost is that a changed runtime package in the lock file alone would not be noticed.

**How does a new developer add a product?**
They run `npm run new:product` and answer the questions. The same checks then run as for a file written by hand.

**What would you do with 100,000 products?**
Files in git stop being practical. The products would move to a database with the same checks on write, and the browser would not load the whole index.
