//! wasm-bindgen bridge: the only crate that knows about JavaScript.
//!
//! Each method converts its result to a plain JS object with
//! serde-wasm-bindgen. Errors become JS exceptions with a short message.

use engine::Store;
use serde::Serialize;
use wasm_bindgen::prelude::*;

fn to_js<T: Serialize>(value: &T) -> Result<JsValue, JsError> {
    serde_wasm_bindgen::to_value(value).map_err(|e| JsError::new(&e.to_string()))
}

#[wasm_bindgen]
pub struct Engine {
    store: Store,
}

#[wasm_bindgen]
impl Engine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Engine {
        Engine {
            store: Store::with_bundled_catalog(),
        }
    }

    /// Every book, once at start-up; the page keeps them and later answers
    /// refer to books by index.
    pub fn books(&self) -> Result<JsValue, JsError> {
        to_js(&self.store.catalog().books())
    }

    /// Search as you type, with the trie trace.
    pub fn search(&self, query: &str) -> Result<JsValue, JsError> {
        to_js(&self.store.search(query))
    }
}

impl Default for Engine {
    fn default() -> Self {
        Self::new()
    }
}
