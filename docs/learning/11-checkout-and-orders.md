# Slice 11: checkout and orders

## What the visitor gets

A checkout on one page with no field for a card. After the order there is a page that shows the steps to delivery. The visitor can cancel, send back, print the receipt or buy the same things again.

## How it flows

The example is the Edgeware low armchair in brick, ordered on 24 December 2026.

1. `web/src/pages/CheckoutPage.vue` draws the fields of `web/src/cart/AddressFields.vue`. 'Use sample details' fills them from `SAMPLE` in `web/src/cart/address.ts`.
2. `place` calls `check` in `AddressFields.vue`. `problemsOf` gives one sentence for each wrong field, and the first one gets the focus.
3. `apply` sends the event `place` with the time of the device, the email, the address and the note.
4. `engine/src/shop.rs` `place` checks that the cart is not empty and that something in it can be sold. `check_address` in `engine/src/orders.rs` checks the address again.
5. The number is one above the last order of this visitor. The first one is Y-10482.
6. `Order::new` copies the lines, the sums and the delivery. `working_day` gives the two dates of the promise: 1 and 6 January 2027.
7. The stock of brick goes from 15 to 14. The bought lines leave the cart, and the code, the delivery and the undo history are cleared.
8. The page goes to `/orders/Y-10482`. `web/src/pages/OrderPage.vue` says 'Thank you, Sam.' and `web/src/orders/StepRod.vue` draws the steps.

The table of steps (`next_steps` in `engine/src/orders.rs`):

| From | To |
| --- | --- |
| placed | packed, cancelled |
| packed | sent, cancelled |
| sent | arriving |
| arriving | delivered |
| delivered | return asked |
| return asked | returned, delivered |
| cancelled, returned | nothing |

A return can start in the first 60 days after delivery. After that, `refresh` takes 'return asked' out of the allowed steps.

Cancel and return. The page asks first with `web/src/parts/Ask.vue`. When an order becomes cancelled or returned, `step` puts its things back in stock. The chair goes from 14 to 15 again.

The visitor is also the store. A button on the order page moves the order one step on.

Buy again. `reorder` puts each line of an old order in the cart, as far as the stock allows. It says which things are no longer sold. It is one change, so one 'Undo' takes it back.

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| A table of allowed steps in Rust 1.100.1 | Flags set by rules in Vue 3.5.48 pages | One place says what is possible, and the page only reads it |
| The order keeps a copy of its lines | Item numbers only | A later price change does not change an old bill |
| Dates from working days | A date from a delivery service | There is no server. Weekends and six closed days a year, such as 25 December, do not count |
| The page sends the time | A clock in the engine | Tests can choose any time |
| No card field | A test payment form | Nothing is sold, and a demo must not collect card numbers |

## What went wrong

- The printed order did not name the store. The print view now has the store name, the order number and the date.
- A question such as 'Cancel order?' now puts the focus on the safe answer.
- Version 1.0.0 promised a delivery on 1 January. The engine and the pages now know the closed days, and a test compares both on seven dates.

## The structure behind it

- A table of steps (`engine/src/orders.rs`): a `match` from one step to a list, O(1).
- The test `the_table_allows_exactly_these_pairs` tries all 64 pairs against a list written by hand. `engine/tests/shop.rs` sends random steps to a real order and compares with a small model.
- A promise: `working_day` counts one day at a time, at most 365. A property test counts the working days between the two dates, and `six_days_a_year_do_not_count` walks through a plain calendar from 2000 to 2100.
- `is_sound` checks a saved order before it is used: the steps follow the table and the sums add up.

## Interview questions

**What stops a cancel after the parcel is sent?**
The table has no step from 'sent' to 'cancelled'. `go` refuses it with a sentence, and the page shows the button only when `can_cancel` is true.

**Two shoppers buy the last chair. What happens?**
Here each browser has its own stock, so both succeed. With a server, the server must lower the stock in one transaction and refuse the second order. The engine could run there too, but the state would move to a database.

**How would you add a real payment?**
A payment service would take the card on its own page, so the store never sees the number. The order would get a step before 'placed' or a payment state of its own. A server must confirm the payment, because the browser cannot be trusted.

**Why does the engine check the address again?**
The page check is for the shopper. The engine check keeps the rule true for every caller, also for a test or a new page that forgets to check.
