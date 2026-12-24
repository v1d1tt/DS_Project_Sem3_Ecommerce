# The engine

`engine/` is the store in pure Rust: catalogue, search, filters, cart, orders and desk. It has no browser type, no clock and no random source. The page gives it the time with each event. `engine-wasm/` is a thin layer that makes it callable from the page.

## One question, one page

`Engine::browse` answers every list in the store. The steps are in this order:

1. **Read the text** (`limits.rs`, `find.rs`). "red sofa under $700 max 2 m wide" becomes the word "sofa", a colour, a price limit and a width limit. "No more than $50", "$50 or less" and "<50" say the same, and "about $50" is $40 to $60. The page gets every limit back as a reading, with the text that is left when the shopper removes it.
2. **Find the words** (`search.rs`). Each word gives points to products: an exact word most, then the start of a word, a synonym, and a repaired typing mistake least. The last word that names a thing says what the shopper wants, so "sofa throw" finds throws and "sofa" does not. "Bathmat" also finds a bath mat, and "book case" a bookcase. Products that only mention the words in passing drop out when others match well.
3. **Filter** (`filters.rs`). Each active filter is one set of products. The result is what all sets share.
4. **Count** (`facets.rs`). A facet uses all sets but its own. That is why a second colour still shows its count after the first one is on.
5. **Pick the page** (`browse.rs`). A small heap finds the best products, so the full result is not sorted.
6. **Help** (`rescue.rs`), only when nothing was found: the same question with one limit less, and products that come close.

The last 32 answers are kept. A new price, stock, order or review empties them.

## Which structure does what

| Structure | File | Feature |
| --- | --- | --- |
| Bit set | `bits.rs` | Filters and facet counts: one bit for each product |
| Order-statistic AVL tree | `avl.rs`, used by `index.rs` | Price, size and rating ranges; the price can change while the store runs |
| Inverted index with sorted lists | `search.rs` | Word search |
| Trie with a bounded edit distance | `trie.rs` | The start of a word, suggestions, typing mistakes |
| Min-heap | `heap.rs` | The packing queue of the desk |
| Bounded min-heap (top k) | `topk.rs` | One page of a long list, similar products, best sellers |
| Graph with edge weights | `graph.rs` | "Often bought together" |
| Hash map with a linked list (LRU) | `lru.rs` | The last answers, recently viewed products |
| Two stacks | `history.rs` | Undo and redo in the cart |
| Table of steps | `orders.rs` | Which step an order can take next |

## The visitor

`Engine::apply` takes one event and returns the whole shop state, or one sentence for the shopper. An event that fails changes nothing.

- **Cart** (`basket.rs`, `checkout.rs`). A change is a short list of edits, and each edit knows the state before and after it. Undo plays the edits backwards. All money is whole cents. The limit for free delivery counts the products before a code, so a code never makes a cart dearer.
- **Orders** (`orders.rs`, `shop.rs`). A new order takes its units out of the stock. A cancelled or returned order puts them back.
- **Reviews** (`shop.rs`). The review of the visitor counts in the rating of the product.
- **Saved state** (`save.rs`). `save` gives a text and `load` reads it. The text can be old or damaged, so `load` reads each entry by itself, checks it and leaves out only the bad ones. It starts fresh when the text has another version or is no JSON. Stock is saved as a difference from the catalogue file.
- **Desk** (`desk.rs`). It adds 14 made-up orders, marked as samples, so that the desk is never empty. `queue` holds what waits in the store, the most urgent order first. `moving` holds what is on the way to the customer or back. `low` holds the 80 colours and sizes that run out first, and the counts `sold_out` and `soon` (two weeks) cover the whole store.

## The bridge

All types that cross to the page are in `engine/src/types.rs`. The TypeScript file is made from them:

```sh
cargo run -p engine --example types --features types -- <file.ts>
```

Events come in through one flat struct (`event.rs`), because the usual serde code for them made the wasm file about 20 KB larger.

## Add a filter

**A filter for some categories only** (seats, heel height) needs no Rust. Add the attribute to `attributes` in the catalogue file, name it in the categories that use it, and give the products a value. The index and the facet follow.

**A filter for the whole store** needs these steps. The example is "ships today":

1. `types.rs`: add the field to `Filters`.
2. `index.rs`: build its set, or a `Column` for a number. If an event can change it, update it in the same place as `stock_changed` or `price_changed`.
3. `filters.rs`: add a `Key` and push the set in `sets`.
4. `facets.rs`: add the facet in the place where the page shows it.
5. `rescue.rs`: add a `cut`, so that an empty list can offer to remove it.
6. `tests/browse.rs`: add it to `passes`, to the facet check and to the random query. The test compares the engine with a plain filter and sort.
7. Make the TypeScript file again.

## Tests

| Where | What it checks |
| --- | --- |
| Next to each structure | The structure against a simple reference, with random input |
| `tests/browse.rs` | Lists, order, pages and facet counts against a plain filter and sort |
| `tests/shop.rs` | Cart, money, stock, orders and saved state under random events, against a second calculation |
| `tests/search.rs` | 136 things that shoppers type; a right product must be in the first five. For 16 plain words the first result must be the thing itself |
| `tests/fuzz.rs` | Random text, odd numbers and damaged saved text: the engine must always answer |

The tests use a copy of the catalogue in `engine/tests/data/`, so a new catalogue does not break them.
