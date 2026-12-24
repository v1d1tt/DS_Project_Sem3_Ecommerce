//! The bridge: the only crate that knows about JavaScript.
//!
//! Every method turns its result into a plain JS object. A problem becomes a JS
//! error with one short sentence that the page can show.

use engine::types::{Card, Event, Query};
use serde::Serialize;
use serde::de::DeserializeOwned;
use wasm_bindgen::prelude::*;

type Answer = Result<JsValue, JsError>;

fn to_js<T: Serialize>(value: &T) -> Answer {
    // Missing values become `null`, as the TypeScript types say.
    let serializer = serde_wasm_bindgen::Serializer::new().serialize_missing_as_null(true);
    value
        .serialize(&serializer)
        .map_err(|e| JsError::new(&format!("The store cannot give this answer: {e}.")))
}

fn from_js<T: DeserializeOwned>(value: JsValue) -> Result<T, JsError> {
    serde_wasm_bindgen::from_value(value)
        .map_err(|_| JsError::new("The store does not understand this question."))
}

fn sentence(problem: String) -> JsError {
    JsError::new(&problem)
}

/// The store.
#[wasm_bindgen]
pub struct Engine {
    inner: engine::Engine,
}

#[wasm_bindgen]
impl Engine {
    /// Open the store with the text of the catalogue file.
    #[wasm_bindgen(constructor)]
    pub fn new(catalog_json: &str) -> Result<Engine, JsError> {
        let inner = engine::Engine::new(catalog_json).map_err(sentence)?;
        Ok(Engine { inner })
    }

    /// `Query` to `Listing`.
    pub fn browse(&mut self, query: JsValue) -> Answer {
        let query: Query = from_js(query)?;
        to_js(&self.inner.browse(&query))
    }

    /// The text so far to `Suggestions`.
    pub fn suggest(&self, text: &str, department: Option<String>) -> Answer {
        to_js(&self.inner.suggest(text, department.as_deref()))
    }

    /// An item number to `Related`.
    pub fn related(&self, item: f64) -> Answer {
        // `as` stops at the ends of u32 and makes 0 of NaN: no such item.
        to_js(&self.inner.related(item as u32).map_err(sentence)?)
    }

    /// An item number to `Choice[]`.
    pub fn choices(&self, item: f64) -> Answer {
        to_js(&self.inner.choices(item as u32).map_err(sentence)?)
    }

    /// Item numbers to `Card[]`; unknown numbers are left out.
    pub fn cards(&self, items: JsValue) -> Answer {
        let items: Vec<u32> = from_js(items)?;
        to_js(&self.inner.cards(&items))
    }

    /// The best sellers as `Card[]`.
    pub fn popular(
        &self,
        department: Option<String>,
        category: Option<String>,
        count: u32,
    ) -> Answer {
        let cards: Vec<Card> =
            self.inner
                .popular(department.as_deref(), category.as_deref(), count);
        to_js(&cards)
    }

    /// Everything that belongs to the visitor: `Shop`.
    pub fn shop(&self) -> Answer {
        to_js(&self.inner.shop())
    }

    /// An `Event` to the `Shop` after it.
    pub fn apply(&mut self, event: JsValue) -> Answer {
        let event: Event = from_js(event)?;
        to_js(&self.inner.apply(event).map_err(sentence)?)
    }

    /// The visitor as text, to keep in the browser.
    pub fn save(&self) -> String {
        self.inner.save()
    }

    /// A saved text to the `Shop` in it.
    pub fn load(&mut self, text: &str) -> Answer {
        to_js(&self.inner.load(text))
    }

    /// The `Desk` at this time, in milliseconds since 1970.
    pub fn desk(&self, now: f64) -> Answer {
        to_js(&self.inner.desk(now as i64))
    }
}
