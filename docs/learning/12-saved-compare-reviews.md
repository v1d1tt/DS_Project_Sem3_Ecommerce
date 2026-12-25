# Slice 12: saved things, comparison, reviews and the account page

## What the visitor gets

A heart to save a thing, a comparison of up to four products at one scale, and reviews that count in the rating. The store remembers the last products the visitor looked at. One page shows everything the browser keeps, with 'Download my data' and 'Delete everything'.

## How it flows

The example is one 5-star review for the Edgeware low armchair.

1. `web/src/product/Reviews.vue` `send` checks the stars and the text. Then `act` sends the event `review` with the item 102012, the stars, the fit answer and the time.
2. `engine/src/shop.rs` `happen` checks the values. It removes an older review of this product and calls `add_review`.
3. `count_stars` adds one to the 5-star count. The counts were 2, 1, 1, 2, 8 and the rating was 3.9 from 14 ratings. Now it is 4.0 from 15.
4. `rating_changed` in `engine/src/index.rs` updates the rating column, and the cache of listings is emptied. A list sorted by rating or filtered by stars is right at once.
5. `web/src/shop/store.ts` `apply` saves the state. `web/src/product/Reviews.vue` shows the review first, with 'Delete my review'.

Saved. `web/src/parts/SaveButton.vue` sends `save` with `on: true`. The engine puts the item first in the list. The message offers 'Undo', which sends the opposite event. `web/src/pages/SavedPage.vue` shows a grid or `web/src/list/ScaleView.vue`.

Compare. `web/src/parts/CompareButton.vue` sends `compare`. A fifth product gets 'You can compare 4 products. Remove one first.' `web/src/parts/CompareBar.vue` stays at the lower edge of list pages. `web/src/pages/ComparePage.vue` draws all products at one scale, then a table. Sizes are also lengths of bars with one shared scale, and a box hides equal rows.

Recently viewed. `web/src/pages/ProductPage.vue` sends `view`. The engine keeps 12 products, the newest first. The home, cart, saved and product pages can show them.

Data in the browser. The cart, orders, saved things and reviews are one text in IndexedDB, under `yardstick:shop`. Units, free space, screen size, height and address are in localStorage (`web/src/shop/prefs.ts`). `web/src/pages/AccountPage.vue` `download` puts both in `yardstick-data.json`. 'Delete everything' calls `forgetAll`.

Sample reviews. The written reviews and the counts are made up, and the page says so. `scripts/catalog/history.ts` `sampleRatings` makes the counts from a fixed seed, so each build gives the same numbers.

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| Lists kept by the engine, in Rust 1.100.1 | Separate stores in Vue 3.5.48 | One saved text, one set of checks, and a review changes search and lists |
| An LRU for viewed products | An array that is cut to 12 | The same structure also caches listings |
| No account needed | A login service | No server holds personal data. Slice 17 adds a demo account inside the browser |
| Download as JSON | No export | The visitor can see everything that is kept |

## What went wrong

- The comparison bar was wider than a 320 px screen and caused 59 px of sideways scroll. It now fits.
- The bar could cover the control with the focus. The page now keeps the focus clear of it.
- The accessibility tool reported controls under the bar as too small. A control is not covered after scrolling, so the test scrolls to the end first.

## The structure behind it

- LRU (`engine/src/lru.rs`): a hash map plus a linked list kept in an array. Look up and insert are O(1) on average. A property test compares it with a `VecDeque`.
- It holds 12 viewed products, and in the engine 32 listings.
- Saved and compare are plain vectors. Compare has at most 4 items, so a search in it costs nothing that matters. `engine/tests/shop.rs` `lists_have_their_limits` checks both limits.

## Interview questions

**How does an LRU get O(1)?**
The hash map finds the node of a key. The doubly linked list lets the node move to the front without moving others. Here the links are array indexes, so no `unsafe` code is needed.

**Can one visitor review a product many times?**
No. A new review replaces the older one, and deleting it takes its stars out again.

**What would change with a real server?**
Reviews would be stored there, with a login or an order check to stop false ones. The rating would be updated in the database, and other visitors would see it. Now only this browser sees a review.

**Does 'Delete everything' work with two tabs open?**
Not fully. The other tab gets the message but finds no saved text, so it keeps its old state in memory. Its next change would save that state again. The fix is to reload on the 'forget' message.
