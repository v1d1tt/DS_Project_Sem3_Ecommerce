# State machines in the app

A state machine is any value that moves through named states, such as "loading, then ready or failed". Many of them were spread over several refs and flags. This page lists every one we found, where it lives and what this pass changed.

Rule used: a machine becomes one explicit type (a union with named states) when the old flags allowed a wrong combination or hid a real bug. Simple ones that were already clear stay as they are.

## Table

| # | Machine | Where | States | Transitions | Change and reason |
|---|---|---|---|---|---|
| 1 | Engine worker health | `web/src/engine/client.ts`, `createClient`, type `Health` | `up`, `down` | `up` to `down` when the worker fires `onerror`. `down` is final. | **Changed.** Before, a broken worker made every call wait for its 10 s timeout, and "Try again" waited again. Now all waiting calls fail at once and later calls fail at once, with "Reload the page". A new worker is not started, because it would not hold the replayed session. |
| 2 | One engine request | `client.ts`, `call` and the `pending` map | pending, resolved, rejected, timed out | Reply or timeout, whichever comes first. A late reply finds no waiter and is dropped. | Not changed: already correct and tested. |
| 3 | Event log saving | `web/src/shop/eventlog.ts`, `createEventLog`, type `LogStatus` | `saving`, `write_failed`, `blocked` | See the diagram below. | **Changed.** Before, a failed read set "memory only" but later writes still ran, so one click could overwrite the saved log with a single event. Now a log that could not be read is never written. Before, one failed write showed the "not saved" note for good; now the next good write clears it. |
| 4 | Save note in the footer | `web/src/App.vue`, `saveStatus` from `session.ts` | none, blocked note, write failed note | Follows `LogStatus`. | **Changed.** One boolean (`memoryOnly`) became the status itself, with a different sentence for "blocked" and for "last change not saved". |
| 5 | Session start | `web/src/shop/session.ts`, `startSession`, `started` | not started or failed (`null`), starting or started (a promise) | A failed replay sets `started` back to `null`, so the next caller tries again, and sets `startError`; the header then offers "Reset saved session" (delete the log, reload). | **Changed** (in `dispatch`). Before, `dispatch` threw when the start failed. On a book page that left "Readers also bought" on "Looking at past orders" for good and logged an unhandled error. Now `dispatch` never throws: it sets `error` and returns `false`. Later (issue 21): a replay that keeps failing is no longer a dead end, because of the reset; the cart and desk pages then show no failure of their own, so there is one notice. |
| 6 | Refused event message | `session.ts`, `error` | empty, a message | Set by a refused or failed `dispatch`, cleared by the next accepted one. | Not changed. It is shared by every page (see "Left for later"). |
| 7 | Catalog load | `web/src/shop/catalog.ts`, `loadCatalog`, `loading` and `books` | not loaded, loading, loaded, failed | A failure clears `loading`, so the next caller retries. | Not changed: small and clear. |
| 8 | Shelf page | `web/src/pages/ShelfPage.vue`, type `Shelf`, and `latest` for stale replies | `loading`, `ready` (holds the result), `failed` (holds the error) | `loading` to `ready` or `failed`. Any later browse that answers moves to `ready`; any that fails moves to `failed`. Replies to older requests are dropped. | **Changed.** Before, `start()` set "ready" after `run()` had already set "failed", so a failed first browse showed "No book matches" instead of the error and "Try again". Before, after a failed search, a later good search kept the failure on screen. The result now lives inside `ready`, so "ready with no result" cannot happen (this also removes a flash of "No book matches" on the first paint). |
| 9 | Search completion | `web/src/shop/SearchBox.vue`, `rest` | no completion, completion shown | Computed from the query and the last answer; nothing is stored. | Not changed: no state to keep in step. |
| 10 | Book page | `web/src/pages/BookPage.vue`, `phase`, `alsoPhase`, `latest`, `added` | page: loading, ready, failed. Also bought: loading, ready, failed. "Added": on for 1.6 s. | The view event runs first, then the also-bought lookup; a reply for a book the reader has left is dropped. | Not changed in the page; the stuck "loading" is fixed in `dispatch` (row 5). |
| 11 | Cart page load | `web/src/pages/CartPage.vue`, `phase` | loading, ready, failed | Retry with "Try again". | Not changed. |
| 12 | Checkout | `CartPage.vue`, type `Checkout` | `idle`, `placing`, `placed` (holds the order number) | See the diagram below. | **Changed.** Before, a double click on "Place demo order" sent two checkouts: the first placed the order, the second was refused with "your cart is empty", so the page showed the confirmation and an error together. Now `placing` ignores more submits and the button is disabled. |
| 13 | Undo and redo buttons | `CartPage.vue`, from `view.can_undo` and `view.can_redo` | enabled, disabled | Owned by the engine (`engine/src/history.rs`). | Not changed: the page only reads the engine's state. |
| 14 | Desk actions | `web/src/pages/DeskPage.vue`, `phase`, `countError` | page: loading, ready, failed. Count field: valid or a message (`parseCount` in `web/src/shop/desk.ts`). | Serve, put back and simulate go through `dispatch`. | Not changed. No "in flight" state is needed: the worker answers in order, and the engine treats "serve" with nothing waiting and "put back" with nothing served as no-ops, so a fast double click cannot do harm. |
| 15 | Order queue | `engine/src/orders.rs` and `engine/src/heap.rs` | waiting, served | serve, put back, checkout, simulate | Not changed: property tests already compare it with a reference. |
| 16 | Bestsellers strip | `web/src/shop/BestsellersStrip.vue`, `phase` | loading, ready, failed | Retry with "Try again". | Not changed. |
| 17 | Lab races | `web/src/pages/LabPage.vue`, type `Cell` per structure and size, `runningAll` | not run, `running`, `done`, `failed` | Run, Run all, Try again. A running cell ignores another Run. | Not changed: already a union. |
| 18 | X-ray last run | `web/src/xray/xray.ts`, `lastRun` | nothing yet, a run | `record()` replaces it. | Not changed. |
| 19 | X-ray sheet on phones | `App.vue`, `sheetOpen` | open, closed | The X-ray button toggles it; Close closes it. | Not changed: one boolean is the right model. |
| 20 | Quantity field | `web/src/shop/QtyStepper.vue`, `draft` and the model value | valid, out of range (hint shown), not a number | A valid number commits at once; the rest is pulled into 1 to 99 when the field is left. | Not changed. |

## Diagrams

### Event log saving (`LogStatus`, `web/src/shop/eventlog.ts`)

```mermaid
stateDiagram-v2
  [*] --> saving
  saving --> blocked: load fails
  blocked --> saving: load works
  saving --> write_failed: write fails
  write_failed --> saving: next write works
  note right of blocked: nothing is written, the shop runs in memory
```

### Checkout (`Checkout`, `web/src/pages/CartPage.vue`)

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> placing: submit
  placed --> placing: submit again
  placing --> placing: more submits are ignored
  placing --> placed: engine accepts
  placing --> idle: engine refuses (error shows)
```

### Shelf (`Shelf`, `web/src/pages/ShelfPage.vue`)

```mermaid
stateDiagram-v2
  [*] --> loading
  loading --> ready: browse answers
  loading --> failed: catalog or browse fails
  ready --> ready: newer browse answers
  ready --> failed: newer browse fails
  failed --> ready: a later browse answers
  failed --> loading: Try again
```

## Tests for the bugs fixed

| Bug | Test |
|---|---|
| A broken worker made every call wait 10 s | `web/src/engine/client.test.ts`, "fails every waiting call at once when the worker breaks" |
| A log that could not be read was written over | `web/src/shop/eventlog.test.ts` and `web/src/shop/session.test.ts`, "never writes over a log it could not read" |
| The "not saved" note never went away | `eventlog.test.ts`, "a failed write is reported, the next write still happens and clears it"; `session.test.ts`, "the not-saved note goes away when a later write works" |
| `dispatch` threw when the session start failed | `session.test.ts`, "dispatch reports a failed start instead of throwing" |
| A failed first browse showed "No book matches" | `web/src/pages/ShelfPage.test.ts`, "shows a failed first browse as a failure with Try again" |
| A failed search stayed on screen after a good one | `ShelfPage.test.ts`, "comes back to the books when a later search answers" |
| A double click placed one order and showed an error | `e2e/desk.spec.ts`, "a double click on Place demo order places one order and shows no error" |
| A replay that kept failing left no way out (issue 21) | `web/src/shop/session.test.ts`, "a failed replay is shown with a reset, and the reset forgets the saved log"; `e2e/eventlog.spec.ts`, "a log the engine refuses offers Reset saved session, which starts fresh" |

## Left for later

- `error` in `session.ts` is shared by every page, so a refusal on one page can still show on the next page until an event is accepted. Refusals are rare now (the UI guards them), so this pass did not change it. A fix would clear it on each route change.
- When the worker is `down`, the fix is a page reload. Starting a new worker would need the session to replay again, which is a bigger change.
