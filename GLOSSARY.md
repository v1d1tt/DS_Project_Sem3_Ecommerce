# Glossary

- **Engine:** the Rust library in `engine/` that holds the whole store state and every data structure. It knows nothing about the browser.
- **Bridge:** the `engine-wasm/` crate that exposes the engine to JavaScript with wasm-bindgen.
- **Worker:** the Web Worker that loads the WASM bridge; the page talks to it with typed messages.
- **Event:** one state change (add to cart, undo, checkout, view a book). Stored in the event log.
- **Event log:** the list of events in IndexedDB. Replaying it rebuilds the store.
- **Trace:** the list of steps one operation took inside a structure (node id + action). The X-ray draws it.
- **X-ray:** the panel that shows the trace and the step count of the last operation.
- **Reference:** a simple, obviously-correct version of a structure (often brute force) that property tests compare against.
- **Express order:** an order the reader marked express; the desk serves it before standard orders.
- **Desk:** the back-office page where orders are served from the heap.
- **Simulated shopper:** a generated order placed by the simulator, marked as simulated everywhere.
- **Lab:** the page that benchmarks each structure against its naive version.
