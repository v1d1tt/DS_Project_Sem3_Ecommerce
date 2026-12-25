# 0013: A demo store with no server and no card field

Status: accepted, 2026-12-23. Text corrected on 2026-12-25.

## Context

Yardstick looks like a real store, but it sells nothing. A visitor must not think that they bought something. A visitor must not type card data. A search engine or an assistant must not treat a demo price as a real offer.

## Decision

- The header of every page says 'Demo store. Nothing is sold or charged.'
- The checkout has no card field and says so. A button fills in a sample address.
- There is no server and no email. What a visitor types stays in the browser ([0001](0001-engine-in-the-browser.md)), also the demo accounts ([0014](0014-demo-sign-in.md)).
- Maker names, product names, prices and reviews are made up. Product pages mark the reviews as samples.
- The structured data of a product has no offer, so a demo price does not enter price comparisons.
- The tools for assistants in the browser can search, read a product, read the cart and add to it. No tool places an order (`web/src/shop/assistant.ts`).

## Consequences

- Nothing that a visitor types reaches the site. The host still sees the internet address of a visitor and the files the browser asks for.
- The store cannot send a receipt or an order update.
- A search result shows no price for a product.
- A future real shop needs a server, payments and a new privacy text. None of that is here.
