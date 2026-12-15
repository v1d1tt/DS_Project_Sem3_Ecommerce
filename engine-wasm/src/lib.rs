//! wasm-bindgen bridge: the only crate that knows about JavaScript.
//!
//! Each method converts its result to a plain JS object with
//! serde-wasm-bindgen. Errors become JS exceptions with a short message.

use engine::{Store, browse::Sort};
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

    /// Search, sort and price range in one call, with the trie and tree traces.
    /// `sort` is `relevance`, `title`, `price_asc` or `price_desc`; anything
    /// else is an error. Prices are cents; the engine swaps and clamps them.
    pub fn browse(
        &self,
        query: &str,
        min_cents: f64,
        max_cents: f64,
        sort: &str,
    ) -> Result<JsValue, JsError> {
        let sort = Sort::parse(sort).map_err(|e| JsError::new(&e))?;
        // `as` saturates and turns NaN into 0, so no number can panic here.
        to_js(
            &self
                .store
                .browse(query, min_cents as i64, max_cents as i64, sort),
        )
    }
}

impl Default for Engine {
    fn default() -> Self {
        Self::new()
    }
}
