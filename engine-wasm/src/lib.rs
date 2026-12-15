//! wasm-bindgen bridge: the only crate that knows about JavaScript.
//!
//! Each method converts its result to a plain JS object with
//! serde-wasm-bindgen. Errors become JS exceptions with a short message.

use engine::{Store, lab};
use serde::Serialize;
use wasm_bindgen::prelude::*;

fn to_js<T: Serialize>(value: &T) -> Result<JsValue, JsError> {
    serde_wasm_bindgen::to_value(value).map_err(|e| JsError::new(&e.to_string()))
}

/// The Lab's data seed: fixed, so the same size always races the same data.
const LAB_SEED: u64 = 2024;

/// A clock in milliseconds: `performance.now()`, which the worker has, or
/// `Date.now()` if it is missing. `std::time` would panic in WebAssembly.
fn clock() -> impl Fn() -> f64 {
    let perf = js_sys::Reflect::get(&js_sys::global(), &JsValue::from_str("performance"))
        .ok()
        .filter(|p| p.is_object());
    let now = perf.as_ref().and_then(|p| {
        js_sys::Reflect::get(p, &JsValue::from_str("now"))
            .ok()
            .and_then(|f| f.dyn_into::<js_sys::Function>().ok())
    });
    move || {
        match (&perf, &now) {
            (Some(p), Some(f)) => f.call0(p).ok().and_then(|v| v.as_f64()),
            _ => None,
        }
        .unwrap_or_else(js_sys::Date::now)
    }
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

    /// One Lab race: a structure against its naive version on synthetic data
    /// of `n` items (1,000, 10,000 or 100,000).
    pub fn race(&self, kind: &str, n: u32) -> Result<JsValue, JsError> {
        let result = lab::race(kind, n, LAB_SEED, clock()).map_err(|e| JsError::new(&e))?;
        to_js(&result)
    }
}

impl Default for Engine {
    fn default() -> Self {
        Self::new()
    }
}
