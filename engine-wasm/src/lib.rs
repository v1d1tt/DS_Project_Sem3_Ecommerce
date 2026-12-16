//! wasm-bindgen bridge: the only crate that knows about JavaScript.
//!
//! Each method converts its result to a plain JS object with
//! serde-wasm-bindgen. Errors become JS exceptions with a short message.

use engine::session::{Event, check_log_len};
use engine::{Store, browse::Sort, lab};
use serde::Serialize;
use wasm_bindgen::prelude::*;

fn to_js<T: Serialize>(value: &T) -> Result<JsValue, JsError> {
    // Missing values (`None`) become `null`, as the TypeScript types say.
    value
        .serialize(&serde_wasm_bindgen::Serializer::new().serialize_missing_as_null(true))
        .map_err(|e| JsError::new(&e.to_string()))
}

fn from_js<T: serde::de::DeserializeOwned>(value: JsValue) -> Result<T, JsError> {
    serde_wasm_bindgen::from_value(value).map_err(|e| JsError::new(&e.to_string()))
}

/// A JS number as a book index. wasm-bindgen would wrap a `u32` argument
/// (so -1 asks for book 4294967295), so take an `f64` and refuse anything
/// that is not a whole number from 0 to `u32::MAX`.
fn book_index(n: f64) -> Result<u32, String> {
    if n.fract() == 0.0 && (0.0..=f64::from(u32::MAX)).contains(&n) {
        Ok(n as u32)
    } else {
        Err(format!("a book index is a whole number from 0, not {n}"))
    }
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

    /// Apply one visitor event (viewed, cart change, undo, redo). An invalid
    /// event throws and changes nothing.
    pub fn apply(&mut self, event: JsValue) -> Result<JsValue, JsError> {
        let event: Event = from_js(event)?;
        let view = self.store.apply(event).map_err(|e| JsError::new(&e))?;
        to_js(&view)
    }

    /// Rebuild the visitor's state from the saved event log. Each entry is
    /// read on its own: one that is not a valid event is skipped and counted,
    /// so one damaged entry cannot fail the whole replay. A log that is not a
    /// list, or is longer than the engine's cap, throws and changes nothing.
    pub fn replay(&mut self, events: JsValue) -> Result<JsValue, JsError> {
        if !js_sys::Array::is_array(&events) {
            return Err(JsError::new("the saved log is not a list"));
        }
        let list: js_sys::Array = events.unchecked_into();
        check_log_len(list.length() as usize).map_err(|e| JsError::new(&e))?;
        let log = list
            .iter()
            .map(|entry| serde_wasm_bindgen::from_value::<Event>(entry).ok())
            .collect();
        let report = self.store.replay(log).map_err(|e| JsError::new(&e))?;
        to_js(&report)
    }

    /// Replace the session with a replay of its shortest log; returns the log
    /// for the page to save and the view after it.
    pub fn compact(&mut self) -> Result<JsValue, JsError> {
        let compacted = self.store.compact().map_err(|e| JsError::new(&e))?;
        to_js(&compacted)
    }

    /// A hash of the catalog's book ids, saved with the log (ADR 0002).
    #[wasm_bindgen(js_name = catalogFingerprint)]
    pub fn catalog_fingerprint(&self) -> String {
        self.store.catalog_fingerprint()
    }

    /// The visitor's state now.
    #[wasm_bindgen(js_name = sessionView)]
    pub fn session_view(&self) -> Result<JsValue, JsError> {
        to_js(&self.store.session_view())
    }

    /// Books bought with the book at index `book`, from every placed order.
    /// An unknown index, or a number that is not an index, throws.
    #[wasm_bindgen(js_name = alsoBought)]
    pub fn also_bought(&self, book: f64) -> Result<JsValue, JsError> {
        let book = book_index(book).map_err(|e| JsError::new(&e))?;
        let result = self.store.also_bought(book).map_err(|e| JsError::new(&e))?;
        to_js(&result)
    }

    /// The `k` best sellers by copies sold; `k` is clamped to 1..=10.
    pub fn bestsellers(&self, k: u32) -> Result<JsValue, JsError> {
        to_js(&self.store.bestsellers(k))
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

#[cfg(test)]
mod tests {
    use super::book_index;

    #[test]
    fn book_index_takes_whole_numbers_in_range_only() {
        assert_eq!(book_index(0.0), Ok(0));
        assert_eq!(book_index(42.0), Ok(42));
        assert_eq!(book_index(f64::from(u32::MAX)), Ok(u32::MAX));
        for bad in [-1.0, 1.5, -0.5, f64::NAN, f64::INFINITY, 4_294_967_296.0] {
            assert!(book_index(bad).is_err(), "{bad} should be refused");
        }
    }
}
