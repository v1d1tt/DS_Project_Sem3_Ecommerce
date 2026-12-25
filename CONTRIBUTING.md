# Contributing

## Start

```sh
npm start
```

You need Node 24. This installs what is missing and starts the store at http://localhost:5173. You need Rust only to change the engine.

## Folders

| Folder | What is in it |
| --- | --- |
| `catalog/` | Products, departments, delivery, codes and synonyms. Edit these by hand |
| `web/src/` | Pages (`pages/`), shared parts (`parts/`), shop logic (`shop/`), styles (`styles/`) |
| `web/public/` | Photos, 3D models and `early.js` |
| `engine/` | The store in Rust |
| `engine-wasm/` | The layer that lets the page call the engine |
| `scripts/` | The catalogue, photos, models, engine and site builds |
| `e2e/` | Browser tests |
| `docs/` | The [plan](docs/PRD.md), [decisions](docs/adr/) and notes |

The words of the code are in the [glossary](GLOSSARY.md). The working rules are in [CLAUDE.md](CLAUDE.md).

## I want to change a product or a price

1. Open `catalog/products/<department>/<slug>.json`.
2. Change it. Prices are in dollars. An earlier price goes in `was` and must be higher. With `sizes`, the first size has the price of the product.
3. Look at the page. It reloads by itself, and a mistake shows with the file and the field.
4. Run `npm run catalog` to check all files.

## I want to add a product

1. Run `npm run new:product`. It asks for the name, category, price, size and photo.
2. Fill in the rest of the new file. The editor completes the fields. Write measures as tokens, for example `{28cm}`, `{2.5kg}` or `{0.4L}`.
3. Say what the product does. The check refuses words that only sell.
4. For more photos, put the files in `catalog/originals/<item>/<file>.jpg`, add them to the product file, and run `npm run photos`. A main photo needs a plain white ground. With [uv](https://docs.astral.sh/uv/) a model finds the product on other grounds too.
5. Commit the product file, `web/public/photos/<item>/` and `catalog/photos.json`.

## I want to change a page or a part

1. Open `/workbench` in development. It shows each component in each state.
2. Change the component. Its states are in `Name.states.ts` next to `Name.vue`.
3. Take colours and sizes from `web/src/styles/tokens.css`.
4. Put the measure in text next to each colour.
5. Do not use a `style` attribute or `v-show` in a finished page. The security policy blocks it.

## I want to add a page

1. Add the component in `web/src/pages/`.
2. Add the route in `web/src/router.ts`. `meta.load` gets the data and `meta.head` gives the title and description.
3. Set `meta.shop` when the page shows what the browser keeps. Set `meta.asks` when the query changes the page, and put `data-asks` on those parts.
4. Add the path to `addresses` in `scripts/site/build.ts`, so that the page gets finished HTML.
5. Link to the page. Then run `npm run build` and `npm run preview`.

## I want to add a filter

Follow [Add a filter](docs/engine.md#add-a-filter). A filter for one category needs no Rust.

## I want to change the engine

1. Install Rust from https://rustup.rs. `rust-toolchain.toml` picks the version.
2. Run `npm run engine` once. It also gets the other tool that it needs.
3. Edit `engine/src/`. A type that the page sees goes in `engine/src/types.rs`. The engine uses no browser type and no wasm-bindgen.
4. With `npm run dev`, a save builds the engine again and reloads the page.
5. Run `npm run test:engine`.
6. Run `npm run engine` and commit `web/src/engine/pkg` and `web/src/engine/types.ts`.

## I want to run the checks

```sh
npm run check            # all checks
npm run check -- web     # the web part
npm run check -- rust    # the Rust part
npm run build            # the finished site in dist/
npm run e2e              # browser tests on that site
```

Before the first browser test, run `npx playwright install chromium`. When a change can make a page slower or faster, run `npm run metrics` and see [metrics](docs/metrics.md).

## I want to write a test

- **Web and scripts:** add `name.test.ts` next to the code, in `web/src/` or `scripts/`. Run it with `npm test`.
- **Engine:** add a property test next to the code, or in `engine/tests/`. Each structure needs one against a simple reference.
- **Browser:** add `name.spec.ts` in `e2e/`. Import `test` from `./fixtures`, which fails on each console error.

## I want to open a pull request

1. Cut a branch `slice/NN-name` from `origin/main`.
2. Run `npm run check`.
3. Give the pull request the title `Slice NN: ...`.
4. Do not add co-author lines to commits or to the pull request.
5. The check 'Lint and test' must pass before the merge.
6. Vercel builds each pull request and adds a comment with a preview. Only the owner of the project can open the preview.
7. A merge to `main` goes live at https://yardstick-store.vercel.app by itself.

## When something goes wrong

| What you see | What to do |
| --- | --- |
| 'The Rust code changed after the last engine build' | Run `npm run engine` and commit the result |
| 'photo "..." is missing' | Run `npm run photos` |
| 'Rust is missing' | Install it from https://rustup.rs. Only changes in the engine need it |
| Port 5173 is in use | The dev server takes the next port. Read the address in the terminal |
| Port 4173 is in use | Stop the other program, or run `npx vite preview --port 4180` |
| A unit test fails, but the code is right | Empty the cache of the test tool: `npx vitest --clearCache` |
