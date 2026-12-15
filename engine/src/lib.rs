//! Trie & True store engine.
//!
//! Pure Rust: no browser or WASM types live here, so the same engine can run
//! in a Web Worker (through `engine-wasm`) or behind a server.

pub mod catalog;
pub mod search;
pub mod store;
pub mod trace;
pub mod trie;

pub use catalog::{Book, Catalog, Format};
pub use store::Store;
pub use trace::{Count, Step, Trace, Tracer};
