# 0003: Hand-written structures, tested against a reference

Status: accepted, 2026-12-16

## Decision

The structures that power features (trie, AVL order-statistic tree, LRU cache, undo/redo stacks, binary heap, graph, top-k) are written by hand in `engine/src/`, with no external crate. Each one has property tests (proptest) that run random operation sequences against a reference built from the Rust standard library or brute force, and assert the same results after every step. Plain `Vec` and `HashMap` from the standard library are allowed as building blocks (arenas, child tables).

Nodes live in arenas (`Vec<Node>`) and point to each other by index, not by `Box` or `Rc`. This avoids `unsafe`, keeps the WASM memory compact, and gives each node a stable id that the X-ray can draw.

## Consequences

- More code than calling `BTreeMap`, which is the point of the project.
- The Lab can compare each structure with the naive version on the same data.
