# Slice 04: book page, recently viewed and cart with undo

## What was built

Every book on the shelf is a link to its own page (`/book/:slug`) with the cover, facts, a quantity stepper (1 to 99) and one "Add to cart" button. A "Recently viewed" strip (the last six books, newest first) shows above the shelf and on the book page. `/cart` lists the lines with quantity steppers, line totals, Remove, the subtotal, and Undo and Redo (also Cmd or Ctrl + Z and Shift + Cmd or Ctrl + Z). The header shows a Cart link with an item count. Reload keeps all of it, because every action is saved as an event and replayed on load (ADR 0002). The X-ray draws the LRU slots or the two undo stacks, and says "Replayed N events" after a load.

## How it flows

1. A click calls `dispatch(event)` in `web/src/shop/session.ts`. It waits for `startSession()`, then calls `engine().call("apply", event)`.
2. `engine-wasm/src/lib.rs` `Engine::apply` reads the JS object into `engine::session::Event` (serde, tagged JSON with a version `v`) and calls `Store::apply`.
3. `engine/src/session.rs` `Session::step` checks the event (book exists, quantity 1 to 99, at most 50 cart lines, `v` is 1). A bad event returns an error and nothing changes.
4. `Viewed` goes to `Lru::put` (capacity 6). A cart event becomes a `Cmd` that remembers what undo needs (old quantity, or the removed line and its position), is carried out, and is pushed with `History::record`. `Undo` and `Redo` call `History::undo` and `redo` and apply the command backwards or forwards.
5. The engine returns a `SessionView`: lines with prices, the subtotal (computed from the catalog, never taken from the page), the recent list, the undo and redo labels ("Remove The Iliad"), the trace, and the diagram data.
6. Only when `apply` succeeds and changed something does the page append the event to the log (`web/src/shop/eventlog.ts`). Writes go through one promise chain, so two quick clicks cannot lose an event.
7. On start, `startSession()` asks the engine for the catalog fingerprint, reads the log with `idb-keyval` (key `trie-true:events:v1`, saved as `{ catalog, events }`) and calls `replay`. `Session::replay` begins empty, applies each event, and counts the ones it skipped. If IndexedDB fails (private mode), the shop works in memory and the footer says so.
8. When the log passes 2000 events, the page calls the engine's `compact`. The engine rebuilds its session from the shortest log that gives the same state and returns that log; the page saves it in place of the old one.

## Design choices

- **Commands that store their own inverse.** Undo does not re-run a diff; it uses the stored old quantity or the removed line and its position. Undo and redo are last-in first-out, so the cart is always exactly as the command expects.
- **No-ops are not recorded.** Adding to a line already at 99, or setting the quantity it already has, changes nothing, so it adds no undo step and no log entry.
- **The engine owns the rules.** The page can only ask. The quantity field also clamps, but that is for comfort; the engine is the check.
- **A cart is a `Vec`.** At most 50 lines, so a linear find is fine and keeps insertion order for free.
- **A log, not a snapshot.** The same log gives the same state (a test checks it), and the X-ray can show the replay as a real trace.

## Hardening the log (issues 21 to 24)

A review found four ways the saved log could go wrong. What changed:

- **One bad entry broke every reload.** The bridge read the whole log as one `Vec<Event>`, so one entry like `{type: "cart_add", book: -1}` failed the replay, every time. Now `Engine::replay` in `engine-wasm/src/lib.rs` reads each entry on its own; a bad one becomes `None`, and `Session::replay` skips and counts it ("Replayed 3 events (5 skipped)"). The page no longer filters entries itself, so the count is honest. If a replay still fails, a banner offers "Reset saved session", which deletes the log and reloads.
- **Replay was quadratic.** Each event built a full `SessionView` (every order row, every order event), so 10,000 events took seconds. Now `Session::step` returns an `Outcome` (the trace and what to draw) and the view is built only by `apply`, or once at the end of `replay`. A test counts view builds: a 5,000-event replay builds one.
- **Nothing was bounded.** The engine refuses a log of more than 5,000 entries (`MAX_LOG`). Undo keeps 100 changes (`History::with_limit`), the served stack keeps 100 orders (`MAX_SERVED`), and the order journal keeps 4,000 events, so a compacted log always fits under the cap. A visitor who fills the journal is not stuck: the cart and desk show the refusal with "Start over" (`web/src/shop/RefusalNote.vue`), which clears the log and reloads. The view no longer carries `order_events`; the page gets them only when it compacts. A test checks that the view does not grow as the history grows.
- **Undo after compaction differed after a reload.** The page wrote a short log but the engine kept the full undo history, so the next undo did different things live and after a reload. Clearing the history is not enough either: replaying the short log's `cart_add` events makes a history of its own. So compaction moved into the engine: `Session::compact` makes the log, then replays it into itself. Live and reloaded sessions are then the same by construction, and a property test applies the same random events, undo and redo included, to both.
- **Saved carts could turn into other books.** Events name books by index, and a catalog change would shift the indexes. The log is now saved with `Catalog::fingerprint` (FNV-1a over the book ids in order). A different fingerprint, or an old log without one, starts fresh with one sentence: "This shop was updated since your last visit, so your saved cart and orders were cleared."

## Tests

- Rust unit tests: prices and subtotal, merge and cap at 99, every kind of invalid event leaves the state unchanged, 50-line limit, remove then undo puts the line back in place, redo is cleared by a new command, empty undo and redo are no-ops, LRU of six.
- Property tests (proptest): random events (some invalid) give a cart equal to a replay of only the effective commands on a `Vec`; undo all then redo all restores the state; the recent list equals a `VecDeque` model; `replay(events)` equals applying one by one.
- Vitest: the write queue keeps order when the first write is slow, survives a failed write; compaction rebuilds the same cart and shelf and kicks in over the cap.
- Log hardening: Rust tests for one view per replay (5,000 events), the 5,000 cap refusing and changing nothing, unreadable entries counted, undo depth 100, a view that does not grow, the order journal cap, the issue 23 example, and a property test that a reload after compaction equals the live session under the same later events; `Catalog::fingerprint` changes when a book is added, removed or moved; `book_index` in the bridge refuses -1, 1.5, NaN and 2^32. Vitest for `readLog` and the session start. Playwright (`e2e/eventlog.spec.ts`): a damaged log replays with a skipped count, a log over the cap offers the reset (also at 375 px), a log from another catalog or with no catalog starts fresh with the notice.
- Playwright (`e2e/cart.spec.ts`): open a book from the shelf, add two, check the subtotal, change quantity, remove, undo, redo; reload keeps cart and recently viewed and shows "Replayed N events"; the six-book limit; keyboard undo and redo; keyboard and click on a card; unknown book; quantity 0 and 1000; empty cart; 375 px.

## Interview questions

**Why store events and not the cart itself?**
Events are small, append-only and easy to write safely. Replaying them is how a database rebuilds its indexes after a crash, and it gives deterministic state: the same log always gives the same cart. The cost is load time, so the log has a cap and a compaction step.

**How do undo and redo work in O(1)?**
Two stacks. A new command is pushed on "done" and empties "undone". Undo pops "done", reverses the command and pushes it on "undone". Redo does the opposite. Each is a pop and a push.

**Why refuse a log over the cap instead of keeping its newest events?**
A log is only meaningful from the start: a checkout needs the cart lines added before it. Cutting the oldest events would rebuild a different session without saying so. The page never writes such a log, so it is damaged; refusing it and offering a reset is honest, and the limits on undo, served orders and the order journal make sure a normal visitor never reaches it.

**Two fast clicks: how do you avoid losing an event?**
The engine answers in order, and the log appends in that order. Each write waits for the one before it in a promise chain, so a slow earlier write cannot finish last and overwrite a newer one.
