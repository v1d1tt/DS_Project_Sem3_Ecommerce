# Slice 03: price tree

## What was built

The shelf has a toolbar under the search box: a Sort select (best match, title A-Z, price low to high, price high to low) and two linked sliders for the lowest and highest price, in whole dollars. A line under them says what the range means for the whole shop, for example "$9–$25 · 63 books, the 41st to 103rd cheapest in the shop". Sort and range live in the URL next to the query (`?q=saga&sort=price_asc&min=9&max=25`). The X-ray draws the AVL tree: the nodes the query touched in blue, in the order they were touched, and the rest in grey.

## How it flows

1. `engine/src/store.rs` `Store::new()` builds the order tree once (`browse::build_tree()`): one key `(price_cents, book_index)` per book, so equal prices stay distinct and sorted by book.
2. `web/src/pages/ShelfPage.vue` reads `sort`, `min`, `max` from the URL. Unknown or non-numeric values fall back to the defaults (`readSort`, `readDollars` in `web/src/shop/browse.ts`); once the catalog is loaded `normalizeRange()` swaps and clamps the range and the URL is rewritten clean. It calls `engine().call("browse", query, minCents, maxCents, sort)`. The top end counts the whole dollar ($25 means up to $25.99), because every price ends in .99.
3. `engine-wasm/src/lib.rs` `Engine::browse()` parses the sort name (unknown names are an error, not a guess) and passes the cents to `Store::browse()`. `f64` to `i64` with `as` saturates and turns NaN into 0, so no input can panic.
4. `engine/src/browse.rs` `browse()` runs the existing trie search, then clamps the range to the shop's lowest and highest price (found with `select(0)` and `select(len-1)`).
   - Price sorts: `OrderTree::range((min, 0), (max, u32::MAX))` returns the keys in order; the engine reads them forward or backward and keeps the books that are in the search set (a `Vec<bool>` by book index).
   - Best match and title: keep the search order (or sort by title) and drop books outside the range, using the keys the walk returned.
   - When the sort is not a price sort and the range is the whole shop, the tree is not used at all.
5. `rank` on both ends of the range gives the readout: `cheapest_rank` is how many books are cheaper than the range, plus one; `dearest_rank` is how many cost no more than the top. The count in the range is the difference.
6. The result carries two traces (trie and tree), the naive step count, the ranks and a pruned snapshot of the tree. `prune()` keeps nodes above depth 6 and every node the trace touched; since every walk starts at the root, a touched node's parent is touched too, so the picture is always one connected tree. Cut subtrees are folded into a "+n" count.
7. `web/src/xray/TreeDiagram.vue` places each node by its in-order index (x) and depth (y), draws edges as thin lines, and fades touched nodes in by step order. Solid blue is a book in the answer; outlined blue was visited on the way. The figure scrolls sideways inside the panel, so it stays readable at 360 px.

## Design choices

- **Key `(price, index)`, not price.** Many books share a price. A pair key keeps every key unique, makes the order stable, and lets a range end be written as `(price, 0)` and `(price, u32::MAX)`.
- **Subtree sizes.** Each node stores how many keys sit below it, so `rank` and `select` are O(log n). That is what turns "cheaper than N books" into one walk instead of a count.
- **Honest naive version.** `naive()` checks every searched book's price (only when the range is narrowed) and then sorts the survivors with a comparator that counts every comparison. The X-ray bars compare tree steps with that count. When the naive way is shorter (a tiny result set), the bars show it and the "fewer than" figure is hidden.
- **Whole dollars in the UI, cents in the engine.** Sliders need a step of 1 unit; the engine keeps integer cents so there is no float rounding.
- **Clamp, do not reject.** A reversed range is swapped and both ends are clamped to the shop's prices. The page can never send an index or a range that panics.
- **The price tree stays off the screen when it does nothing.** A plain search still shows the trie X-ray, as in slice 02.

## Tests

- Property test (proptest): random queries, ranges (some reversed, some far outside the shop) and all four sorts return the same books in the same order as "search, filter by price, sort" built from the standard library; the ranks equal counts over the whole shop; the naive step count matches.
- Unit tests: clamping and swapping, unknown sort name, empty shop, a range between two prices, the pruned tree is connected, shallow and keeps every touched node, the tree does less work than a full sort.
- Vitest: URL reading, range normalising, URL building, the rank text and the X-ray title.
- Playwright: sort by price changes the first card; the range narrows the count and the readout; the URL survives a reload; `?min=-5&max=abc&sort=evil` falls back safely; an empty range offers a way back; the X-ray shows the tree at 375 px with no sideways page scroll.

## Interview questions

**Why an AVL tree and not just sort the books?**
A sort costs O(n log n) every time. The tree is built once; a range query then costs O(log n + k) for k results, and rank and select cost O(log n). The tree also keeps working if prices change, while a sorted array needs O(n) to insert.

**How does a range query skip most of the tree?**
At each node it goes left only if the low end is smaller than the node's key, and right only if the high end is larger. A subtree that cannot hold a key in range is never entered, so the walk is one path to the start of the range plus the nodes inside it.

**How do you get "the 41st cheapest" without counting?**
Each node stores its subtree size. `rank(key)` walks down once and adds `left.size + 1` every time it goes right, which is the number of keys smaller than the key.
