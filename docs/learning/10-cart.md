# Slice 10: cart, promo codes and delivery

## What the visitor gets

A cart that stays after a reload and stays the same in two tabs. A thing that is added, removed or moved gets a message with 'Undo', and the cart page has undo and redo. The shopper can keep a thing for later, try a promo code and choose a delivery.

## How it flows

The example is one click on 'Add to cart' for the Edgeware low armchair in brick.

1. `web/src/product/BuyBox.vue` `add` builds the SKU `102012-brick` and calls `act` with `{ type: 'add', sku, qty: 1 }`.
2. `web/src/shop/say.ts` `act` calls `apply`. Later it says 'Edgeware low armchair is in your cart.' with an 'Undo' button.
3. `web/src/shop/store.ts` `apply` takes the Web Lock `yardstick:shop`, reads what another tab saved (`refresh`) and sends the event to the engine.
4. `web/src/engine/client.ts` sends a message to `web/src/engine/worker.ts`, which calls `apply` in `engine-wasm/src/lib.rs`.
5. `engine/src/event.rs` `FlatEvent` reads the object into an `Event`.
6. `engine/src/shop.rs` `happen` calls `put`. The new quantity is the quantity in the cart plus one, cut to `most`: the stock, at most 20. Here `most` is 15.
7. `record` stores the change with the name 'Add Edgeware low armchair'. The edit says: list 'cart', SKU `102012-brick`, from 0 to 1.
8. `engine/src/checkout.rs` `cart` builds the lines and sums. Subtotal 38900 cents. The chair weighs 28.5 kg, which is above 25 kg, so the only delivery is two-person at 4900. Total 43800. Free delivery needs 51100 more.
9. `store.ts` gets the new shop, writes the text of `save` to IndexedDB with a new `rev`, and posts the `rev` to the other tabs.

Undo and redo. One click is one `Change`, a list of small edits. Each edit holds the old and the new value, so undo applies the reverse. 'Empty cart' is one change with many edits. The history keeps 100 changes.

Money. All sums are whole cents in `u64`. A percent code rounds half up: `(subtotal * pct + 50) / 100`.

Promo codes (`catalog/store.json`): FIRSTINCH is 10% on a first order above $50, BIGFIT is $40 off above $400, POSTFREE makes standard delivery free from $25. A code that does not fit yet stays on the cart with one sentence, for example 'Add $11.00 more to use BIGFIT.' for this chair.

Delivery. Standard is $6.50 and free from $75, express is $16, two-person is $49 and free from $900. Large means a side above 120 cm or more than 25 kg.

Saved state. `engine/src/save.rs` `save` writes one JSON text with a version number. It saves stock as the difference from the catalogue. `load` checks every part, drops what is gone and tells the shopper by name. A text it cannot read gives a fresh start.

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| State in the engine, events in, one `Shop` out | A Vue store with the rules in TypeScript | Each rule stands in one place and has property tests |
| Keep the whole state as one text | Keep an event log and replay it (ADR 0002, replaced) | A replay grew with each click and needed compaction |
| IndexedDB with idb-keyval 6.3.0 | localStorage | It does not block the page |
| Web Locks and `BroadcastChannel` | Last write wins | Two tabs cannot write over each other |
| One flat struct for events | A serde enum with a `type` field | The serde code made the wasm file 20 KB larger |

## What went wrong

- After a reload the page could write an empty state before it read the saved one. Now the engine loads first, and all tabs share one lock.
- Prices were in dollars in one file and in cents in another. All money is now cents from the catalogue script on.
- The cart page jumped when the saved state arrived (layout shift 0.757). The main part now has a least height, and the shift is 0.
- On a wide window that was scrolled down, the message about the cart covered the name of the product. It now goes to the lower edge when the cart is out of view.

## The structure behind it

- Undo history (`engine/src/history.rs`): two stacks, 'done' and 'undone'. A new change empties 'undone'. Undo and redo move one change in O(size of the change). Dropping the oldest of 100 changes moves the others, O(100).
- The test compares it with a list of commands and a cursor. `engine/src/basket.rs` also compares undo and redo with a full copy of every state.
- `engine/tests/shop.rs` sends random events. It checks that a refused event changes nothing, that the sums agree with the catalogue, and that save and load give the same shop.

## Interview questions

**Why undo with reverse edits and not copies of the cart?**
An edit is a few fields, and a copy grows with the cart. The history is also saved in the browser, so small entries matter. The test uses full copies as the reference.

**What happens when two tabs change the cart at the same time?**
`apply` runs inside a lock that all tabs share. It first loads what the other tab saved, then applies its own event and saves. A browser without Web Locks runs without this protection.

**Can a visitor change the saved text and get a cheaper cart?**
Yes, in one way. Cart lines hold no price, and `load` checks quantities and codes. But price changes from the manager page are part of the text, so a visitor can write their own price. That is acceptable for a demo only. A real store must keep prices and orders on a server.

**Why cents and not decimal numbers?**
Binary decimals cannot hold most prices exactly. Whole cents add without rounding, and only the percent code needs one rounding rule.
