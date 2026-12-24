# 0009: The page types are made from the Rust types

Status: accepted, 2026-12-23

## Context

The engine and the page share many types: products, cards, carts, orders and events. These types were written by hand two times, once in Rust and once in TypeScript (258 lines). The two copies can differ, and nothing says so.

## Decision

`engine/src/types.rs` is the one place for a type that crosses to the page. `npm run engine` uses ts-rs to write `web/src/engine/types.ts`. Nobody edits that file.

Events come into the engine through one flat struct (`engine/src/event.rs`). The usual serde code for an enum with a `type` field made the WebAssembly file about 20 KB larger.

Money is whole cents, lengths are whole millimetres, weights are grams and times are milliseconds. Large integers are `number` in TypeScript. A missing value is `null`.

## Consequences

- A change in Rust that the page does not follow fails the type check of `npm run check`.
- `types.ts` is in git, so work on pages needs no Rust.
- The names of the engine calls are still written by hand, in `web/src/engine/api.ts` and `engine-wasm/src/lib.rs`.
- The flat struct accepts any field. The engine checks at run time that an event has the fields it needs, and refuses one that does not.
