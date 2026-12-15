# 0001: Run the Rust engine in the browser as WebAssembly

Status: accepted, 2026-12-16

## Context

The old project was a C++ HTTP server. A server needs a host with a running process and a database, and the owner's only signed-in host is Vercel (static sites and serverless functions, no disk, no long-running process). A hosted database would need the owner to accept new terms. The point of the project is to show data structures working, which needs no shared state between visitors.

## Decision

Write the store engine as a pure Rust library (`engine/`). Compile it to WebAssembly with wasm-bindgen (`engine-wasm/`) and run it in a Web Worker. Each visitor gets a private store in their own browser.

## Consequences

- The live demo is instant and costs nothing; no cold starts, no accounts.
- The X-ray can return every step of every operation without a network round trip.
- No multi-user features: the order desk works on the visitor's own orders plus simulated shoppers, labelled as simulated.
- No server-side auth to show in this project. The engine has no WASM types in it, so a server (for example Axum) could wrap it later.
