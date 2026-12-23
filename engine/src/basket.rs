//! What the visitor wants to buy, and how it changes.
//!
//! Every change is a short list of edits, and every edit knows the state before
//! and after it. So undo is the same edits backwards, and nothing has to be copied.
//! The basket keeps the number the shopper asked for. When the stock goes down,
//! only the view shows less; when it comes back, so does the number.

use crate::history::History;
use serde::{Deserialize, Serialize};

/// How many changes can be taken back.
pub const MOST_UNDO: usize = 100;

/// Some units of one variant.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Item {
    pub sku: String,
    pub qty: u32,
}

/// The two lists of a basket.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum List {
    Cart,
    Later,
}

/// One small step from one state to the next.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Edit {
    /// The number of `sku` goes from `from` to `to`; 0 means "not in the list".
    /// `at` is its place in the list.
    Number {
        list: List,
        sku: String,
        at: usize,
        from: u32,
        to: u32,
    },
    Promo {
        from: Option<String>,
        to: Option<String>,
    },
    Delivery {
        from: Option<String>,
        to: Option<String>,
    },
}

impl Edit {
    /// The edit that takes this one back.
    fn reverse(self) -> Self {
        match self {
            Self::Number {
                list,
                sku,
                at,
                from,
                to,
            } => Self::Number {
                list,
                sku,
                at,
                from: to,
                to: from,
            },
            Self::Promo { from, to } => Self::Promo { from: to, to: from },
            Self::Delivery { from, to } => Self::Delivery { from: to, to: from },
        }
    }
}

/// What one click did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Change {
    /// For the undo button: "Remove Claw hammer".
    pub label: String,
    pub edits: Vec<Edit>,
}

/// The cart, the list for later, the code and the way of delivery.
#[derive(Debug, Clone)]
pub struct Basket {
    pub cart: Vec<Item>,
    pub later: Vec<Item>,
    pub promo: Option<String>,
    pub delivery: Option<String>,
    pub history: History<Change>,
}

impl Default for Basket {
    fn default() -> Self {
        Self {
            cart: Vec::new(),
            later: Vec::new(),
            promo: None,
            delivery: None,
            history: History::with_limit(MOST_UNDO),
        }
    }
}

impl Basket {
    /// One of the two lists.
    pub fn list(&self, list: List) -> &[Item] {
        match list {
            List::Cart => &self.cart,
            List::Later => &self.later,
        }
    }

    /// The number of a variant in a list, 0 when it is not there.
    pub fn number(&self, list: List, sku: &str) -> u32 {
        let found = self.list(list).iter().find(|i| i.sku == sku);
        found.map_or(0, |i| i.qty)
    }

    /// Set the number of a variant. New things go to the end of the list.
    pub fn set(&mut self, list: List, sku: &str, to: u32, edits: &mut Vec<Edit>) {
        let items = self.list(list);
        let place = items.iter().position(|i| i.sku == sku);
        self.edit(
            Edit::Number {
                list,
                sku: sku.to_string(),
                at: place.unwrap_or(items.len()),
                from: self.number(list, sku),
                to,
            },
            edits,
        );
    }

    /// Set the code.
    pub fn set_promo(&mut self, to: Option<String>, edits: &mut Vec<Edit>) {
        let from = self.promo.clone();
        self.edit(Edit::Promo { from, to }, edits);
    }

    /// Set the way of delivery.
    pub fn set_delivery(&mut self, to: Option<String>, edits: &mut Vec<Edit>) {
        let from = self.delivery.clone();
        self.edit(Edit::Delivery { from, to }, edits);
    }

    fn edit(&mut self, edit: Edit, edits: &mut Vec<Edit>) {
        let same = match &edit {
            Edit::Number { from, to, .. } => from == to,
            Edit::Promo { from, to } | Edit::Delivery { from, to } => from == to,
        };
        if !same && self.take(&edit) {
            edits.push(edit);
        }
    }

    /// Do one edit. False when the basket is not in the state before the edit;
    /// that only happens with a saved text that somebody changed.
    fn take(&mut self, edit: &Edit) -> bool {
        match edit {
            Edit::Promo { from, to } => {
                let fits = self.promo == *from;
                self.promo.clone_from(to);
                fits
            }
            Edit::Delivery { from, to } => {
                let fits = self.delivery == *from;
                self.delivery.clone_from(to);
                fits
            }
            Edit::Number {
                list,
                sku,
                at,
                from,
                to,
            } => {
                if self.number(*list, sku) != *from {
                    return false;
                }
                let items = match list {
                    List::Cart => &mut self.cart,
                    List::Later => &mut self.later,
                };
                match (*from, *to) {
                    (0, 0) => return false,
                    (0, qty) if *at <= items.len() => {
                        let sku = sku.clone();
                        items.insert(*at, Item { sku, qty });
                    }
                    (_, to) => match items.get_mut(*at) {
                        Some(item) if item.sku == *sku && to > 0 => item.qty = to,
                        Some(item) if item.sku == *sku => {
                            items.remove(*at);
                        }
                        _ => return false,
                    },
                }
                true
            }
        }
    }

    /// Remember the edits of one click.
    pub fn record(&mut self, label: String, edits: Vec<Edit>) {
        if !edits.is_empty() {
            self.history.record(Change { label, edits });
        }
    }

    /// Take the last change back. False when that is not possible.
    pub fn undo(&mut self) -> bool {
        let Some(change) = self.history.undo() else {
            return false;
        };
        let mut back = change.edits.into_iter().rev().map(Edit::reverse);
        back.all(|edit| self.take(&edit))
    }

    /// Do the last change again. False when that is not possible.
    pub fn redo(&mut self) -> bool {
        let Some(change) = self.history.redo() else {
            return false;
        };
        change.edits.iter().all(|edit| self.take(edit))
    }

    /// Does the history belong to this basket? Goes all the way back, all the way
    /// forward and to the present again.
    pub fn history_fits(&self) -> bool {
        let mut walk = self.clone();
        let (undos, redos) = (self.history.done().len(), self.history.undone().len());
        (0..undos).all(|_| walk.undo())
            && (0..undos + redos).all(|_| walk.redo())
            && (0..redos).all(|_| walk.undo())
            && walk.cart == self.cart
            && walk.later == self.later
            && walk.promo == self.promo
            && walk.delivery == self.delivery
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    type State = (Vec<Item>, Vec<Item>, Option<String>, Option<String>);

    fn state(b: &Basket) -> State {
        let b = b.clone();
        (b.cart, b.later, b.promo, b.delivery)
    }

    proptest! {
        /// The reference keeps a full copy of every state.
        #[test]
        fn undo_and_redo_match_full_copies(
            clicks in prop::collection::vec((0u8..7, 0u8..4, 0u32..4), 0..160),
        ) {
            let mut basket = Basket::default();
            let mut states = vec![state(&basket)];
            let mut now = 0usize;
            for (click, which, number) in clicks {
                let sku = format!("{which}-red");
                match click {
                    0 => {
                        basket.undo();
                        now = now.saturating_sub(1);
                    }
                    1 => {
                        basket.redo();
                        now = (now + 1).min(states.len() - 1);
                    }
                    _ => {
                        let mut edits = Vec::new();
                        match click {
                            2 => basket.set_promo((number > 0).then_some(sku), &mut edits),
                            3 => basket.set_delivery((number > 0).then_some(sku), &mut edits),
                            4 => {
                                // Two edits in one change.
                                let qty = basket.number(List::Cart, &sku);
                                basket.set(List::Cart, &sku, 0, &mut edits);
                                if qty > 0 {
                                    basket.set(List::Later, &sku, qty, &mut edits);
                                }
                            }
                            _ => basket.set(List::Cart, &sku, number, &mut edits),
                        }
                        if !edits.is_empty() {
                            states.truncate(now + 1);
                            states.push(state(&basket));
                            if states.len() > MOST_UNDO + 1 {
                                states.remove(0);
                            }
                            now = states.len() - 1;
                        }
                        basket.record("Change".into(), edits);
                    }
                }
                prop_assert_eq!(&state(&basket), &states[now]);
                prop_assert_eq!(basket.history.done().len(), now);
                prop_assert_eq!(basket.history.undone().len(), states.len() - 1 - now);
                prop_assert!(basket.history_fits());
            }
        }
    }
}
