# Slice 05: checkout and order desk

## What was built

The cart page has a shipping choice (Standard or Express) and one button, "Place demo order". There are no name, address or payment fields: it is a demo and nothing is charged. Placing an order empties the cart and clears the cart's undo history, then shows the order number with a link to the desk. The `/desk` page lists waiting orders in serve order (express first, then oldest first). "Serve next" moves the first order to a served list (newest on top). "Put back last served" moves the newest served order back. "Add simulated shoppers" (1 to 20, default 5) adds generated orders, each labelled "Simulated shopper N"; the visitor's own orders say "You". The X-ray draws the heap as an array row and as a tree, marks the slots the last operation touched, shows the served stack, and counts what a sorted list would have cost.

## How it flows

1. A click calls `dispatch(event)` in `web/src/shop/session.ts` with `checkout`, `serve`, `unserve` or `simulate`. The page sends a fresh random seed with `simulate`; the engine keeps it in the event.
2. `engine/src/session.rs` `Session::step` checks the event. `checkout` needs a non-empty cart and room in the queue. `simulate` needs a count from 1 to 20 and room for all of them. A refused event changes nothing, and a cart is kept if its checkout is refused.
3. `engine/src/orders.rs` `OrderQueue` holds every order ever placed, a `MinHeap<(u8, u32)>` of waiting keys and a `Stack<u32>` of served order numbers. The key is `(0 for express or 1 for standard, sequence number)`, so the order is express first and then oldest first. `place` pushes the key, `serve` pops the heap and pushes the stack, `put_back` pops the stack and pushes the original key back into the heap.
4. Simulated orders come from a small seeded generator (`Rng` in `session.rs`, splitmix64). The same seed gives the same books, quantities and express flags, so a replay makes the same orders.
5. The engine returns a `SessionView` with the waiting list (sorted from a copy of the heap), the served list, the next order number, the trace and a `heap` diagram: the array in slot order, the served stack, and the slots the steps touched.
6. The page logs the event only if the trace has steps (the same rule as slice 04): serving an empty desk changes nothing and is not logged.
7. The X-ray bars compare the heap steps with `naive_steps`, counted on a sorted `Vec` that is kept next to the heap with `Count`: scan from the front to find the place, shift what follows; taking the front shifts the rest down.

## Design choices

- **Checkout empties the cart and clears its undo history.** An order is not something to undo from the cart. Undoing would mean taking an order back out of the desk. The desk has its own "put back" for that.
- **A stable key, not a stable heap.** A binary heap is not stable, so the sequence number is part of the key. Two orders of the same kind never compare equal, and the oldest leaves first.
- **Put back keeps the original key.** The order returns to the place its key says, not to the back of the queue.
- **Orders are never deleted.** They move between the heap and the served stack. That is why `orders[seq - 1]` works as a lookup, and why every basket stays available (`Store::baskets`, a list of book index lists) for the co-purchase graph in slice 06.
- **Caps.** At most 500 waiting orders. The served stack keeps the last 100 (older ones cannot be put back), and the journal keeps at most 4,000 order events (ADR 0002). At 500, checkout, simulate and put back return a clear error. The page also checks the count field (a whole number from 1 to 20) before it sends anything; the engine checks again.
- **Compaction keeps the orders.** The slice 04 compaction rebuilt only the cart and the recent list. A checkout takes its lines from the cart, and the cart events that made them are gone after compaction. So the engine keeps a journal of accepted order events; each checkout in it carries its lines, and they come back as `cart_add` lines then `checkout`, `simulate`, `serve` and `unserve` in the original order. The compact log (now made by the engine, see slice 04) is recent books, then these order events, then the current cart. Replaying it gives the same queue, the same served list and the same order numbers. The order of serve and put back events matters, because "serve" always takes the smallest key and later orders can be express.
- **After "simulate 20" the diagram draws the last placement only.** The trace keeps all 20 sift-ups, but they ran on an array that changed after each one, so marking all their slots on the final array showed a path that never ran.
- **The diagram names the direction, not new trace steps.** The heap trace uses `place`, `compare`, `swap`, `take-root` and `move-last`. A push sifts up, a pop sifts down; the diagram carries that as `direction`.

## Tests

- Rust unit tests: express before standard and oldest first; put back keeps the key; empty serve and put back change nothing and trace nothing; the 500 cap and the full-desk put back; checkout takes the cart and its undo history; a refused checkout keeps the cart; simulate is seeded, labelled and range-checked (0, 21, 999, `u32::MAX`); baskets; event JSON.
- Property tests (proptest): the queue against `std::collections::BinaryHeap` with `Reverse((priority, seq))` and a `Vec` as the served stack, over random place, serve and put back, also checking that the sorted list holds the same order; replay equals applying one by one over random cart and order events; a compacted log replays to the same queue, served list, order numbers, cart and recent books.
- Vitest: `parseCount` accepts 1 to 20 and refuses 0, 21, 999, -3, 2.5, empty and words; compaction puts the order events between the shelf and the cart.
- Playwright (`e2e/desk.spec.ts`): place a standard and an express order and see express served first; serve, put back; simulated shoppers are labelled and the X-ray draws the heap; reload keeps queue and served list in the same order; counts 999, -3, 0, 2.5, text and empty are refused with a message; the checkout has two radios and no text fields; 375 px has no sideways scroll, with the X-ray sheet open.

## Interview questions

**Why is the sequence number part of the heap key?**
A binary heap does not keep equal items in order. With `(priority, seq)` no two keys are equal, so the heap order is the same as "express first, then oldest first". This is the usual way to make a priority queue stable.

**What does a heap cost, compared with a sorted list?**
Both can give the next item in the right order. The sorted list pays on insert (find the place and shift) and on taking the front (shift the rest). The heap sifts along one path of height about log n for push and pop. The X-ray counts both on the same operations.

**How did you keep replay and compaction correct with orders?**
Orders depend on the cart at checkout time, which compaction throws away. So the engine remembers the lines of every accepted checkout and gives a short event list that rebuilds the same orders in the same order. A property test compacts random sessions and checks that the replay has the same queue, served list and numbers.
