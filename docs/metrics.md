# Metrics

Goal: the general store must be better than version 0.1.0 in user interface (UI), user experience (UX) and developer experience (DX). Agent experience (AX) is measured too, because shoppers now send assistants to shops.

'Before' was measured on version 0.1.0 on 2026-12-23, on a MacBook (Apple silicon, 10 cores) with the production build.

`npm run build`, then `npm run metrics` measures the speed rows, the two search rows, the shopper rows, the developer rows and the agentic browsing score. One part runs alone with `npm run metrics -- speed` (or `use`, `search`, `dev`). The times are true only on a quiet computer. The other rows come from a test or from the tool named in the row.

How the script counts:
- A tap target is the area that takes the tap, which can be larger than the control. A link inside a sentence does not count.
- A new visitor types each address field that the page shows. 'Buy the same thing again' starts at 'Your orders' and ends with a placed order.
- 'Fresh clone' takes the last commit, with a warm npm cache. The Rust edit is timed after one build in the clone.

One honest note: Lighthouse was already at 99 to 100 for version 0.1.0, because that shop had no photos. Speed is therefore a limit to keep, not a place to gain. The gains must show in what a shopper can do.

## UI

| Metric | Before | Target | After |
|---|---|---|---|
| Real photos per product | 0 | 3 or more | |
| Pages with accessibility rule failures (axe, 2 widths) | 6 of 6 | 0 | |
| Tap targets under 24 px on the home page at 375 px | 83 of 211 | 0 | |
| Main controls of 44 px or more on the home page at 375 px | 42 of 211 | 90 % or more | |
| Widths from 320 to 1920 px with sideways scroll | 0 of 6 | 0 of 6 | |
| Text and ground pairs with contrast under 4.5 to 1 | not checked | 0, checked in tests | |
| Lighthouse performance, mobile (home, department with a filter, product, cart) | 99 (home), 100 (product), 100 (cart) | 95 or more, with photos | |
| Largest paint, mobile (home, product) | 1.7 to 2.0 s, 1.1 s | under 2.5 s, with photos | |
| Layout shift | 0 | under 0.02 | |

## UX

| Metric | Before | Target | After |
|---|---|---|---|
| Search: right product in the first 5 results | 13 of 30 test queries (43 %) | 95 % or more of 100 test queries | |
| Search: test queries that end with an empty page | 16 of 30 | 0 | |
| Store features a shopper expects, from the list of 40 below | 12 | 38 or more | |
| Steps from product page to placed order, new visitor | not realistic (no address, no delivery choice) | 8 fields or fewer, 4 screens or fewer | |
| Steps to buy the same thing again | 4 clicks | 2 clicks | |
| Clicks to list everything that fits a 90 cm gap | not possible | 3 | |
| Changes a visitor can undo | cart only | cart, saved items, filters, order cancel | |
| Time from a filter click to new results (95th percentile, 4x slower CPU) | not measured | under 100 ms | |

## DX

| Metric | Before | Target | After |
|---|---|---|---|
| Fresh clone to running shop | 15.6 s, with Rust already installed | under 10 s, Node only | |
| Commands after the clone | 2 and a Rust toolchain | 1 | |
| Engine edit to result in the browser | 3.7 s and a manual reload | under 4 s, no reload by hand | |
| Add a product | edit a 3,200-line file, rebuild Rust, make a cover | 1 command, no Rust | |
| Lines of page-to-engine types written by hand | 258 | 0, generated from Rust | |
| All local checks (`npm run check`) | 9.8 s | under 10 s | |
| CI on a pull request, median | 124 s | under 100 s | |

## AX

| Metric | Before | Target | After |
|---|---|---|---|
| Lighthouse agentic browsing score | 50 | 100 | |
| Pages with full text before any script runs | 0 | all | |
| Products with structured data (schema.org) | 0 | all | |

## The 40 store features

The list is our own. It follows what shoppers meet in large general stores.

| Area | Feature | 0.1.0 | 1.0.0 |
|---|---|---|---|
| Find | Departments menu with sub-categories | no | |
| Find | Search box on every page | no | |
| Find | Suggestions while typing | no | |
| Find | Search accepts typing mistakes | no | |
| Find | Search knows synonyms | no | |
| Find | Limits in the query (price, size) | no | |
| Find | Filters with counts | no | |
| Find | Several filter values at once | no | |
| Find | Applied filters shown, each can be removed | no | |
| Find | Price filter | yes | |
| Find | Sort by price | yes | |
| Find | Filters kept in the address | yes | |
| Find | Breadcrumbs | no | |
| Find | Next steps on a page with no results | no | |
| Product | Several photos, with zoom | no | |
| Product | Saved items list | no | |
| Product | Choice of colour and size | no | |
| Product | Stock shown | yes | |
| Product | Delivery date and cost before the cart | no | |
| Product | Return terms on the product page | no | |
| Product | Specification table | yes | |
| Product | Reviews with a rating spread | no | |
| Product | Write a review | no | |
| Product | Similar products | no | |
| Product | Bought together | yes | |
| Product | Recently viewed | yes | |
| Product | Compare products | no | |
| Product | Size guide | no | |
| Cart | Cart count on every page | yes | |
| Cart | Change quantity and remove | yes | |
| Cart | Undo | yes | |
| Cart | Save for later | no | |
| Cart | Promo code | no | |
| Cart | Delivery cost in the cart | no | |
| Cart | Cart survives a reload | yes | |
| Checkout and after | Guest checkout with address and delivery choice | no | |
| Checkout and after | Confirmation with an order number | yes | |
| Checkout and after | Order status and history for the shopper | no | |
| Checkout and after | Cancel and return | no | |
| Checkout and after | Buy again | no | |
