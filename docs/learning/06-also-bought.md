# Slice 06: readers also bought and bestsellers

## What was built

A book page has a "Readers also bought" section: up to four books, each a small card link with "bought together N times". With no shared orders it says "Nobody has bought this with another book yet." and links to the desk to add simulated shoppers. The shelf has a "Bestsellers" strip (top five by copies sold) between the browse bar and the results. It is not shown at all until an order exists. The X-ray has a new diagram, the neighbourhood: the book in the middle, up to eight neighbours around it with the edge weights, and the four the page shows in blue.

Both answers use every placed order: the visitor's and the simulated ones, served or not. Serving an order or putting it back changes nothing here.

## How it flows

1. `Store::apply` (`engine/src/store.rs`) runs the session event, then `sync_sales`. Orders are never deleted, so the new ones are the tail of `Session::orders()`; each is added to `Sales`. `Store::replay` starts a new `Sales` and syncs again, so a replayed log builds the same graph.
2. `Sales::add_order` (`engine/src/recs.rs`) calls `CoGraph::add_basket` (`graph.rs`) and adds the quantities to a copies-sold list.
3. The page calls `alsoBought(book)` or `bestsellers(k)` (`engine-wasm/src/lib.rs` -> `Store` -> `Sales`). An unknown book number is an error. `k` is clamped to 1..=10.
4. `also_bought` reads one adjacency list with `CoGraph::neighbours` (visit, scan each neighbour, pick the best four). `bestsellers` offers every sold book to `top_k` (`topk.rs`), a size-k min-heap.
5. `BookPage.vue` sends the "viewed" event first, then asks for the neighbours, so the neighbourhood is the last picture in the X-ray. `BestsellersStrip.vue` runs when the shelf loads and records its run only when the shelf has no search and no filter.
6. `web/src/shop/recs.ts` builds the X-ray diagram, the texts and the circle layout. `NeighbourhoodDiagram.vue` draws it.

## Design choices

- **Graph nodes are title ranks.** The graph breaks ties by the lower node, and the shop wants ties by title. So the graph is built over each book's place in title order, and answers are turned back into catalog indices. `graph.rs` and `topk.rs` stay as they were.
- **A named tracer.** The structures trace ranks. A small tracer in `recs.rs` records the book index and the title instead, so the step log reads "The Odyssey, together 2" and not "7 weight 2".
- **The naive way is real code.** For also-bought, `naive_also_bought` scans every basket for the book and tallies the others, then sorts. For bestsellers, `naive_bestsellers` sorts every sold book and counts each comparison. Both are counted with `Count`, and the property test uses them as references. With only a few orders the naive way can be cheaper; the bars show the real numbers.
- **Only sold books enter the heap.** A book with no sales is not a bestseller, so both the heap and the naive sort see the same list.
- **The diagram shows eight, the page four.** `drawn` is the top eight in the same order as `items`, so the blue ones are exactly the ones on the page.
- **No bestsellers when nothing was sold.** The shelf looks as it did for a new visitor.

## Tests

- Rust unit tests: counts and ties by title; a book nobody paired; unknown books and bad lines are ignored; the drawn list extends the chosen list; k is clamped; the graph costs fewer steps than pair counting with many orders; checkout and simulate feed the graph; serve and put back do not change it.
- Property tests (proptest): graph answers equal brute-force pair counting over raw baskets, and bestsellers equal a full sort (`recs.rs`); applying events one by one and replaying the log build the same graph, checked against pair counting over `Store::baskets()` (`store.rs`).
- Vitest (`recs.test.ts`): the texts, title cutting, the circle layout, the diagram mapping, mapping indices to books.
- Playwright (`e2e/also-bought.spec.ts`): a new visitor sees no strip and the empty state with its link; after simulated shoppers the strip and the also-bought list appear and survive a reload; a search keeps the X-ray; hostile book addresses show the not-found page; 375 px has no sideways scroll.

## Interview questions

**Why adjacency lists, and what does one lookup cost?**
The graph is sparse: 200 books, and each order links only a few. A list per book holds just the real edges. Reading the neighbours of one book costs the length of its list, not the number of orders. Updating an edge scans one list, so it costs the degree of the node.

**Why a heap of size k for bestsellers?**
The heap holds the best k so far and its root is the worst of them, so each book needs one comparison with the root. That is n log k at worst, and the heap never grows past k. A full sort costs n log n and keeps everything just to throw most of it away.

**How do you keep the graph right after a reload?**
The graph is not saved. The saved thing is the event log. On load the engine replays the log, starts an empty `Sales`, and adds each order again, so the graph is a pure function of the orders. A property test checks that replay and one-by-one give the same answers.
