//! wasm-bindgen bridge: the only crate that knows about JavaScript.
//!
//! Each method converts its result to a plain JS object with
//! serde-wasm-bindgen. Errors become JS exceptions with a short message.

use engine::Store;
use engine::session::Event;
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

    /// Apply one visitor event (viewed, cart change, undo, redo). An invalid
    /// event throws and changes nothing.
    pub fn apply(&mut self, event: JsValue) -> Result<JsValue, JsError> {
        let event: Event = from_js(event)?;
        let view = self.store.apply(event).map_err(|e| JsError::new(&e))?;
        to_js(&view)
    }

    /// Rebuild the visitor's state from the saved event log; invalid events are skipped.
    pub fn replay(&mut self, events: JsValue) -> Result<JsValue, JsError> {
        let events: Vec<Event> = from_js(events)?;
        to_js(&self.store.replay(events))
    }

    /// The visitor's state now.
    #[wasm_bindgen(js_name = sessionView)]
    pub fn session_view(&self) -> Result<JsValue, JsError> {
        to_js(&self.store.session_view())
    }
}

impl Default for Engine {
    fn default() -> Self {
        Self::new()
    }
}
