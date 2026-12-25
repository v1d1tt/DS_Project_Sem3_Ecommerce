# PRD: Yardstick

A general online store that shows every product at its true size. Colour means size: each product gets one of ten colours by its longest side, so a shopper can walk the shop from a ring to a sofa.

Owner: Vidit Arora. Version 2 of this plan, written 2026-12-23. It replaces the bookshop plan of version 0.1.0 (see the git history). The owner gave a free hand, so the choices below were made without an interview. Each one has a written reason, and the owner can change it.

## Problem

1. Version 0.1.0 sold only books and explained its own data structures on the page. A visitor saw a study project, not a shop.
2. Online shops hide the fact that decides many returns: the size. Dimensions sit in a table far down the page, and photos show a ring and a sofa at the same width.

## Users

1. **Shopper**, often on a phone with a tape measure in the other hand. Wants to know: does it fit, what does it cost, when does it come.
2. **Store manager**. Packs orders, watches stock, changes prices.
3. **Developer** who opens the repository. Wants to run it, change one product or one button, and see the result in seconds.
4. **Recruiter** with three minutes. Wants proof that this is a complete product with sound engineering.

## What makes it different

- **Colour means size.** Ten size classes from 'up to 5 cm' to 'over 2 m', one colour each. The colour is always shown together with the measure in text, never alone.
- **The line-up.** The home page puts products from all departments on one floor line at the same scale. Pick a size and the camera zooms there.
- **Fits my space.** Type the width, depth and height of a gap. The shop shows what fits, best fit first.
- **To scale.** Any listing can switch from photos to true relative size. A product page draws the product next to a person, a door or a coin.
- **One unit switch.** cm or inches, in the header, for the whole shop, text included.

## Scope

A visitor can: browse 12 departments, search with typos, synonyms and limits ('black lamp under $60'), filter with live counts, compare, save, see stock, choose colour and size, use a cart with undo, use promo codes, check out as a guest or with a demo account, follow, cancel and return an order, buy again, write a review, look at products in 3D. A manager can sign in, pack orders, change stock and prices, and read sales.

Pages that a shop needs: help, delivery, returns, size guide, privacy, terms, photo credits.

## Not in scope

- Payments. The shop is a demo and says so on every page. It never asks for a card number.
- Accounts on a server. Each visitor has a private store in their own browser (ADR 0001), and the sign-in is a demo in that browser (ADR 0014). The privacy page says it in one paragraph.
- Names of data structures or algorithms on the site. They belong in `docs/engine.md`.

## Data

About 330 products with real photos and real sizes from Amazon Berkeley Objects (CC BY 4.0, credit page and `catalog/CREDITS.md`). Maker names, product names, prices, stock, reviews and the order history are made up. Reviews are marked as sample reviews on the site.

## Stack

| Part | Usual default | Options looked at | Pick and reason |
|---|---|---|---|
| Store logic | TypeScript in the page, or a hosted search service | TypeScript, Rust, Algolia or Meilisearch | Rust, compiled to WebAssembly, in a worker. The engine exists, has property tests, and the page never blocks on a filter. No service, no key, no cost |
| Screens | React with Next.js | Next.js, Nuxt, Vue with Vite | Vue 3 with Vite, already here. Pages are prerendered by a small script, so there is no server to run |
| Styling | Tailwind | Tailwind, UnoCSS, plain CSS | Plain CSS with design tokens and cascade layers. The design system is a set of rules about length and colour, and tokens say that directly |
| Typeface | Inter | 17 open typefaces drawn on the same screen | National Park (OFL): letters made for a router bit in wood, with tabular digits and true fractions for inches |
| Photos | Unsplash links | Unsplash, generated images, ABO | ABO: the only open set with real measures and 3D models for the same products |
| 3D | three.js by hand | three.js, model-viewer | `<model-viewer>`: AR on phones and hotspots come built in |
| Host | Vercel | Vercel, Netlify, Cloudflare | Vercel, already connected to the repository |

## Metrics

Targets and results are in [metrics.md](metrics.md). Each number has a script that measures it again.

## Slices

Each slice is one branch, one pull request and one GitHub issue, and it ships to the live site.

| Slice | What the visitor gets |
|---|---|
| 08 General store | New name, new look, 12 departments, listings with filters, product pages, cart |
| 09 Search | Typos, synonyms, limits in the query, suggestions, no dead ends |
| 10 Cart | Save for later, undo, promo codes, delivery options |
| 11 Orders | Checkout, confirmation, tracking, cancel, return, buy again |
| 12 Account | Saved items, compare, reviews, recently viewed, address book |
| 13 True size | Fits my space, to-scale views, 3D and AR |
| 14 Store manager | Packing queue, stock, prices, sales |
| 15 Developer experience | One-command start, no Rust needed for UI work, product wizard, component page, docs |
| 16 Release | Quality pass, metrics, README, demo video, version 1.0.0 |
| 17 Demo sign-in | Accounts for shoppers and a sign-in for the store manager, for show, inside the browser |
