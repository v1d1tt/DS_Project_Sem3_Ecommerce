//! Trie & True store engine.
//!
//! Pure Rust: no browser or WASM types live here, so the same engine can run
//! in a Web Worker (through `engine-wasm`) or behind a server.

pub mod avl;
pub mod browse;
pub mod catalog;
pub mod graph;
pub mod heap;
pub mod history;
pub mod lab;
pub mod lab_data;
pub mod lru;
pub mod orders;
pub mod recs;
pub mod search;
pub mod session;
pub mod store;
pub mod topk;
pub mod trace;
pub mod trie;

pub use catalog::{Book, Catalog, Format};
pub use store::Store;
pub use trace::{Count, Step, Trace, Tracer};
