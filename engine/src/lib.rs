//! The store engine: catalogue, search, filters, cart, orders and desk.
//!
//! Pure Rust with no browser type, no clock and no random source. The page
//! reaches it through `engine-wasm`; a server could use the same code.

pub mod avl;
pub mod bits;
pub mod catalog;
pub mod graph;
pub mod heap;
pub mod history;
pub mod lru;
pub mod text;
pub mod topk;
pub mod trie;
pub mod types;
