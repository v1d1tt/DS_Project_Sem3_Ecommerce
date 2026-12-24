# 0005: Products are data, loaded at run time

Status: accepted, 2026-12-23. Replaces the catalogue that was compiled into the engine.

## Context

In version 0.1.0 the book list was compiled into the WebAssembly file. To change one price you had to edit a 3,200-line file, install Rust and rebuild. A general store has many products and changes them often.

## Decision

- One product is one file: `catalog/products/<department>/<slug>.json`. Departments, delivery rules, promo codes and synonyms are files too. A JSON schema (`catalog/schema/product.schema.json`) describes the fields of a product.
- `npm run catalog` reads the files, checks every rule, and writes two things: one compact index for the engine (search, filters, cart) and one small file per product for its page.
- The engine takes the index as text when it starts. It contains no product.
- Events and orders name a product by its item number and a variant by its SKU, never by position. A product that was removed is dropped from a saved cart with a message.

## Consequences

- To add or change a product you need Node only, and the page updates at once in development.
- The engine can run any shop. The tests use a small catalogue of their own.
- The index is a second download (81 KB with brotli for 330 products). It is cached by its content hash.
