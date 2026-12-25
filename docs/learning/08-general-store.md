# Slice 08: general store

## What the visitor gets

A store with 330 products in 12 departments, where every product has its true width, depth and height. The home page shows 15 products next to each other at one scale. Every list has filters that show how many products each value gives, and the address holds the whole list.

## How it flows

From a file to a shelf. The example is the sofa list with the colour red.

1. One product is one file, for example `catalog/products/furniture/bramwell-low-back-sofa.json`. Sizes are in cm and prices in dollars.
2. `scripts/catalog/read.ts` `readCatalog` checks each file against `catalog/schema/product.schema.json` with Ajv. It also checks store rules: the check digit of the item number, one stock number for each size, a photo for each colour, and no selling words.
3. `scripts/catalog/build.ts` `engineCatalog` turns dollars into cents and cm into mm. It writes the index to `web/src/generated/catalog.json`, the menus to `web/src/generated/shop.json`, and one file per product to `web/public/data/p/`.
4. `web/src/engine/worker.ts` starts the Rust engine and gives it the index as text. `engine/src/index.rs` `Index::new` builds one bit set for each filter value and one ordered tree for each number.
5. The address `/d/furniture/sofas?colour=red` goes to the loader in `web/src/router.ts`. `web/src/shop/query.ts` `readQuery` turns it into a `Query`.
6. `engine/src/browse.rs` `Engine::browse` runs `find`, takes one page of the best products and counts the facets in `engine/src/facets.rs`.
7. The result is one product, the Bramwell low-back sofa in rust. The colour facet still shows blue 5, green 2 and brown 2, so a shopper can add a second colour.
8. `web/src/pages/ListingPage.vue` draws the cards, the filters and the chips. A click on a filter changes the address, and the list follows.

The size class is the longest side. The ten limits are in `catalog/store.json`, and the ten colours are in `web/src/styles/tokens.css`. The class gives a CSS class such as `.rod-10`, and the measure in text always stands next to the colour.

The photo way:

- `scripts/photos/build.ts` gets the original, then `scripts/photos/cutout.py` cuts a main photo out of its white ground with a model (rembg).
- The script writes AVIF files in two sizes, plus a tiny third file for main and room photos. It notes width, height, object box and mean colour in `catalog/photos.json`.
- `scripts/catalog/scale.ts` `shownWidth` finds the true width of a main photo. `photoWidth` in the product file wins. Without it, the two sides of the product that fit the shape of the photo give the scale.
- On the home page, `stand` in `scripts/catalog/build.ts` puts the products on one floor, in cm. `web/src/home/stage.ts` is the camera: pixels for each cm and the place of the left end. `fly` zooms so that the change feels even.

Finished pages:

1. `scripts/site/build.ts` runs two Vite builds, one for the browser and one for Node.
2. `web/src/prerender.ts` `render` runs the loader of each address with the same engine and writes 415 HTML pages. The page data sits in the HTML as JSON.
3. `web/src/main.ts` takes over (hydrates) the page with `createSSRApp`. It needs no request for the data.
4. An address with filters starts anew with `createApp`, because the finished HTML holds the list without filters. `web/public/early.js` hides the parts with `data-asks` until the right list is there.

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| One JSON file per product, checked by a schema and Ajv 8.20.0 | A list in the Rust code; a database | A price change needs Node only (`docs/adr/0005-products-are-data.md`) |
| Vue 3.5.48, vue-router 5.7.6 and Vite 8.4.4 | Next.js, Nuxt, Astro | The project already used Vue. There is no server to run |
| Prerender with one small script and Vue's server renderer | Nuxt or Astro | About 400 pages, one template, no server runtime (`docs/adr/0007-prerendered-pages.md`) |
| Photos and sizes from Amazon Berkeley Objects (CC BY 4.0) | Stock photos, made pictures | The only open set found with real sizes and 3D models for the same products |
| AVIF with sharp 0.35.6, cut-outs with rembg 2.0.97 | JPEG on white | A product stands on a colour, so it needs a true cut-out |

## What went wrong

- The first browse sorted the full result for each page. A bounded heap that keeps only the best products up to that page made it faster. Equal results now have one order, because the place in the catalogue decides.
- A facet that counted with its own filter on showed 0 for every other value. A facet now uses all filters but its own.
- About 45 cut-out photos had half transparent parts that nobody saw on a white sheet. A script that measures transparency found them.
- About 13 products had wrong sizes. A check of numbers passed. A drawing of all products at one scale showed the errors.
- A download script hid a certificate error with a silent `except`. Errors now stop the script with the address in the message.
- `v-show` writes an inline style, and the strict security policy blocks it in finished HTML. The shop menu stood open. The `hidden` attribute fixed it.
- A filter address showed the unfiltered list for a moment. The `data-asks` attribute fixed it.
- On a phone the ten size buttons shared one row, so each was only 38 px wide. They now stand in two rows of five.

## The structure behind it

- Bit set (`engine/src/bits.rs`): one bit for each product. Filtering is `and`, a facet count is `shared`. Both cost O(n / 64). It is compared with `BTreeSet`.
- AVL tree with subtree sizes (`engine/src/avl.rs`): insert, remove, `rank` and `select` cost O(log n), a range costs O(log n + k). A price can change while the store runs. It is compared with `BTreeSet`, and the column on top of it with a plain list (`engine/src/index.rs`).
- Bounded min-heap (`engine/src/topk.rs`): the best k of m products cost O(m log k). Here k is 24 times the page number. It is compared with a full sort.
- The whole list is compared with a plain filter and sort in `engine/tests/browse.rs`.

## Interview questions

**Why bit sets and not a filter over an array?**
Each filter value is built one time. After that, a list is a few `and` operations over 64 products at a time, and the same sets give the facet counts. A plain filter would read every product again for every facet. With 100,000 made-up products, a browse takes 1.1 to 2.1 ms (`docs/benchmarks.md`).

**Why is the list built on the build machine and again in the browser?**
The finished HTML lets a person or a search engine read the page before any script runs. The browser then takes over the same DOM with the same Vue components. The cost is that a component must not read `window` while it renders.

**What would you change with a million products?**
The index is a second download, 81 KB with brotli for 330 products, so it grows with the catalogue. The next step is to move the engine to a server. The engine crate has no browser type, so a server can wrap it.

**How do you know that two photos have the same scale?**
Each main photo has a width in mm from the size of the product and the object box of the photo. It is an estimate for photos with a tilted view, so the script gives no width when no two sides fit. Then the product file must give `photoWidth`.
