# 0003: Hand-written structures, tested against a reference

Status: accepted, 2026-12-16. Text corrected on 2026-12-24.

## Context

This project started as a data structures project. The store needs fast answers for search, filters, sorting and the cart, from a file that a browser loads once.

## Decision

Write by hand, in `engine/src/`, the structures that answer the shopper. Use no crate for them. [The engine notes](../engine.md) list each structure and the feature that uses it.

Each structure has a property test (proptest). The test gives it random input and compares the result with a simple reference. Plain `Vec` and `HashMap` from the standard library are allowed as building blocks.

The trees and the lists keep their nodes in arenas (`Vec<Node>`) and link them by index, not by `Box` or `Rc`. The engine has no `unsafe` code.

## Consequences

- There is more code than with the structures of the standard library.
- A structure can fit the store. The tree counts its nodes, so a price slider gets its bars without a walk over all products.
- The site never names a structure or an algorithm. A shopper sees what the store does. The names are in the code and in `docs/engine.md`.
- Speed is measured in [benchmarks](../benchmarks.md).
