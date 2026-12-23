//! Reads an event of the page.
//!
//! Serde can read an enum with a "type" field by itself, but it keeps the whole
//! object in a buffer first, and that code alone is a tenth of the wasm file. One
//! flat struct with every possible field does the same for much less.

use crate::types::{Address, Event, Step};
use serde::Deserialize;

/// All fields that an event can have.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct FlatEvent {
    r#type: String,
    sku: Option<String>,
    qty: Option<u32>,
    code: Option<String>,
    id: Option<String>,
    at: Option<i64>,
    email: Option<String>,
    address: Option<Address>,
    note: String,
    number: Option<String>,
    to: Option<Step>,
    item: Option<u32>,
    on: Option<bool>,
    stars: Option<u32>,
    fit: Option<String>,
    title: String,
    text: String,
    name: String,
    count: Option<u32>,
    price: Option<u32>,
    was: Option<u32>,
}

impl TryFrom<FlatEvent> for Event {
    type Error = String;

    fn try_from(e: FlatEvent) -> Result<Self, String> {
        let kind = e.r#type.clone();
        e.read()
            .ok_or_else(|| format!("the event \u{201c}{kind}\u{201d} is not known or not complete"))
    }
}

impl FlatEvent {
    /// The event, or nothing when a field is missing.
    fn read(self) -> Option<Event> {
        Some(match self.r#type.as_str() {
            "add" => Event::Add {
                sku: self.sku?,
                qty: self.qty?,
            },
            "qty" => Event::Qty {
                sku: self.sku?,
                qty: self.qty?,
            },
            "remove" => Event::Remove { sku: self.sku? },
            "later" => Event::Later { sku: self.sku? },
            "to-cart" => Event::ToCart { sku: self.sku? },
            "remove-later" => Event::RemoveLater { sku: self.sku? },
            "empty" => Event::Empty,
            "undo" => Event::Undo,
            "redo" => Event::Redo,
            "promo" => Event::Promo { code: self.code? },
            "no-promo" => Event::NoPromo,
            "delivery" => Event::Delivery { id: self.id? },
            "place" => Event::Place {
                at: self.at?,
                email: self.email?,
                address: self.address?,
                note: self.note,
            },
            "step" => Event::Step {
                number: self.number?,
                to: self.to?,
                at: self.at?,
            },
            "reorder" => Event::Reorder {
                number: self.number?,
            },
            "save" => Event::Save {
                item: self.item?,
                on: self.on?,
            },
            "compare" => Event::Compare {
                item: self.item?,
                on: self.on?,
            },
            "no-compare" => Event::NoCompare,
            "view" => Event::View { item: self.item? },
            "forget-views" => Event::ForgetViews,
            "review" => Event::Review {
                item: self.item?,
                stars: self.stars?,
                fit: self.fit?,
                title: self.title,
                text: self.text,
                name: self.name,
                at: self.at?,
            },
            "remove-review" => Event::RemoveReview { item: self.item? },
            "stock" => Event::Stock {
                sku: self.sku?,
                count: self.count?,
            },
            "price" => Event::Price {
                item: self.item?,
                price: self.price?,
                was: self.was,
            },
            _ => return None,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::Address;

    /// Every kind of event survives the way to JSON and back, so the names here
    /// and the names for the page cannot drift apart.
    #[test]
    fn reads_what_the_types_say() {
        let sku = || "1-red".to_string();
        let text = || "x".to_string();
        let events = [
            Event::Add { sku: sku(), qty: 2 },
            Event::Qty { sku: sku(), qty: 0 },
            Event::Remove { sku: sku() },
            Event::Later { sku: sku() },
            Event::ToCart { sku: sku() },
            Event::RemoveLater { sku: sku() },
            Event::Empty,
            Event::Undo,
            Event::Redo,
            Event::Promo { code: text() },
            Event::NoPromo,
            Event::Delivery { id: text() },
            Event::Place {
                at: 5,
                email: text(),
                address: Address::default(),
                note: text(),
            },
            Event::Step {
                number: text(),
                to: Step::ReturnAsked,
                at: 5,
            },
            Event::Reorder { number: text() },
            Event::Save { item: 1, on: true },
            Event::Compare { item: 1, on: false },
            Event::NoCompare,
            Event::View { item: 1 },
            Event::ForgetViews,
            Event::Review {
                item: 1,
                stars: 5,
                fit: text(),
                title: text(),
                text: text(),
                name: text(),
                at: 5,
            },
            Event::RemoveReview { item: 1 },
            Event::Stock {
                sku: sku(),
                count: 3,
            },
            Event::Price {
                item: 1,
                price: 3,
                was: Some(4),
            },
        ];
        for event in events {
            let json = serde_json::to_string(&event).unwrap();
            let back: Event = serde_json::from_str(&json).unwrap();
            assert_eq!(back, event, "{json}");
        }
        for bad in [
            "{}",
            r#"{"type":"nope"}"#,
            r#"{"type":"add","sku":"1"}"#,
            "3",
        ] {
            assert!(serde_json::from_str::<Event>(bad).is_err(), "{bad}");
        }
    }
}
