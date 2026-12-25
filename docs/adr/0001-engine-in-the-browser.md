# 0001: Run the Rust engine in the browser as WebAssembly

Status: accepted, 2026-12-16. Text corrected on 2026-12-25.

## Context

The first version of this project was a C++ HTTP server. A server needs a host with a running process and a database. The owner's only signed-in host is Vercel. It serves static files and functions, with no disk and no long-running process. A hosted database needs the owner to accept new terms. Search, filters and a cart need no state that visitors share.

## Decision

Write the store engine as a Rust library with no browser type (`engine/`). Compile it to WebAssembly with wasm-bindgen (`engine-wasm/`) and run it in a Web Worker. Each visitor gets a private store in their own browser.

## Consequences

- The site is static files. It has no running costs and no cold start.
- A change in one browser does not show in another. Stock and prices are private to the visitor.
- The store manager works on the orders of the visitor and on 14 made-up orders, marked as made up.
- No server checks anything. The sign-in is a demo inside the browser ([0014](0014-demo-sign-in.md)).
- The engine has no WebAssembly types, so a server can use the same code later.
- The engine starts after the page shows. See [0007](0007-prerendered-pages.md).
