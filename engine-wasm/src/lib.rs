//! wasm-bindgen bridge: the only crate that knows about JavaScript.
//!
//! Each method converts its result to a plain JS object with
//! serde-wasm-bindgen. Errors become JS exceptions with a short message.

use engine::Store;
use serde::Serialize;
use wasm_bindgen::prelude::*;

#[derive(Serialize)]
struct Stats {
    books: usize,
    cultures: usize,
}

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

    /// Size of the shop, for the header.
    pub fn stats(&self) -> Result<JsValue, JsError> {
        let c = self.store.catalog();
        to_js(&Stats {
            books: c.len(),
            cultures: c.culture_count(),
        })
    }
}

impl Default for Engine {
    fn default() -> Self {
        Self::new()
    }
}
