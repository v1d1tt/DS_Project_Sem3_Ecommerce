# Slice 14: store manager

## What the visitor gets

The other side of the shop at `/manager`. Orders wait to be packed, next to the box they fit in. Stock and prices can be changed, and charts show the sales of 30 days.

## How it flows

The example is the manager on 24 December 2026 in a fresh browser.

1. `web/src/pages/ManagerPage.vue` calls `useDesk` in `web/src/manager/desk.ts`.
2. `desk` asks the engine for `desk(Date.now())`.
3. `engine/src/desk.rs` `samples` makes 14 open orders from the newest of the made-up old orders. Four are packed already. The orders of the visitor join them.
4. Orders to pack or send go into a heap. The key is: express first, then the last promised day, then the older order. The first is Y-10470.
5. `web/src/manager/PackDesk.vue` shows it. `boxFor` in `web/src/manager/boxes.ts` picks the box. Y-10470 is a dinner set of 267 x 267 x 25 mm and 7.98 kg, so it gets the medium box.
6. 'Send it' sends the event `step`, and the next order in the pile comes to the desk.

The smallest box. There are six boxes, the smallest first. Each thing must go in when it lies on its best side. With several things, their volume may fill 75% of the box.

Stock. The head of the list counts 51 sold-out colours and sizes, and 23 that run out within two weeks. 'Days left' is the stock times 30, divided by the units sold in 30 days. `web/src/manager/StockDesk.vue` suggests an order for six weeks, in steps of five. For the white wall charger, with 0 in stock and 20 sold, that is 30.

Prices. `web/src/manager/PriceDesk.vue` shows the card as shoppers see it while the price is typed. A change sends the event `price` or `stock`. The message has 'Undo', which sends the old value. A new price moves all sizes of a product by the same amount.

Sales. The old orders name products, not colours. `past_variant` gives each one a colour by a fixed rule, so the numbers are the same on every visit. The orders of the visitor count from the moment they are placed.

Charts. `web/src/manager/DayChart.vue` draws the days as SVG columns. The arrow keys read one day after another. The grid lines stand at round amounts.

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| SVG by hand in Vue 3.5.48 | A chart library | Two simple charts, no added script, and the security policy allows no inline styles |
| A box rule in TypeScript | A real packing algorithm | Exact 3D packing is hard, and the desk only suggests |
| Sums computed in the engine on each call | Stored totals | 3,200 old orders are quick to add, and no total can get stale |
| Made-up orders | An empty desk | A visitor can try the desk at once |

## What went wrong

- The first desk only counted the orders on the way. It now lists them, so they can be moved on.
- The low stock list was short. It is now longer and puts best sellers first among equals.

## The structure behind it

- Binary min-heap (`engine/src/heap.rs`): push and pop in O(log n). The test compares it with `std::collections::BinaryHeap` on random operations.
- Top 10 (`engine/src/topk.rs`): a heap of size k, O(n log k). The test compares it with a full sort.
- The queue and the sums are checked in `engine/tests/shop.rs` `the_desk_counts_and_sorts`.

## Interview questions

**Why a heap for a queue of 14 orders?**
At this size a sort would do the same. The heap is the right shape when orders arrive one by one and only the next is needed. Here the queue is built again on each call, so the gain is small.

**Is the box choice always right?**
No. Two long things can pass the volume rule and still not fit side by side. A real warehouse would place the things one by one, or try boxes with a packing heuristic.

**What would change with a real server?**
The desk would read orders from a database, and totals would be updated when an order changes. Staff would need a real login. The sign-in of slice 17 is a demo, and it opens a store that exists only in the browser of the visitor.

**Why is 'days left' only a rough number?**
It assumes that the next weeks sell like the last 30 days. It does not know seasons or delivery times from suppliers.
