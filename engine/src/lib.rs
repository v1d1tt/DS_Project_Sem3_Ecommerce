//! The store engine: catalogue, search, filters, cart, orders and desk.
//!
//! Pure Rust with no browser type, no clock and no random source. The page
//! reaches it through `engine-wasm`; a server could use the same code.

pub mod avl;
pub mod basket;
pub mod bits;
pub mod browse;
pub mod cards;
pub mod catalog;
pub mod checkout;
pub mod desk;
pub mod engine;
pub mod event;
pub mod facets;
pub mod filters;
pub mod find;
pub mod graph;
pub mod heap;
pub mod history;
pub mod index;
pub mod limits;
pub mod lru;
pub mod order;
pub mod orders;
pub mod related;
pub mod rescue;
pub mod save;
pub mod search;
pub mod shop;
pub mod suggest;
pub mod text;
pub mod topk;
pub mod trie;
pub mod types;

pub use engine::Engine;
