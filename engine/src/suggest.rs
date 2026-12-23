//! What the search box offers during typing.

use crate::engine::Engine;
use crate::order::sort_by;
use crate::search::{Word, phrase_key};
use crate::text::{self, is_filler};
use crate::types::{FoundCategory, Query, Suggestions};
use std::collections::HashSet;

const MOST_SEARCHES: usize = 6;
const MOST_CATEGORIES: usize = 4;
const MOST_CARDS: usize = 6;
/// How many ideas are tried before the box gives up on one source.
const TRIED: usize = 12;

impl Engine {
    /// Searches, categories and products for the text so far.
    pub fn suggest(&self, text: &str, department: Option<&str>) -> Suggestions {
        let query = Query {
            text: text.to_string(),
            department: department.map(str::to_string),
            ..Query::default()
        };
        let found = self.find(&query);
        if found.matched.is_none() && found.readings.is_empty() {
            return Suggestions {
                corrected: Vec::new(),
                searches: Vec::new(),
                categories: Vec::new(),
                cards: Vec::new(),
                total: 0,
            };
        }
        let mut categories: Vec<FoundCategory> = Vec::new();
        for c in &self.catalog.categories {
            let bits = self.index.category.get(&c.id);
            let count = bits.map_or(0, |b| b.shared(&found.sets.all));
            if count > 0 {
                categories.push(FoundCategory {
                    department: self.catalog.departments[c.department].id.clone(),
                    category: c.id.clone(),
                    name: c.name.clone(),
                    count,
                });
            }
        }
        sort_by(&mut categories, &|a, b| b.count.cmp(&a.count));
        categories.truncate(MOST_CATEGORIES);
        let best = self.ranked(&found, MOST_CARDS);
        Suggestions {
            searches: self.searches(&query, &found.words),
            categories,
            cards: best.iter().map(|&p| self.found_card(&found, p)).collect(),
            total: found.sets.all.count(),
            corrected: found.corrected,
        }
    }

    /// Longer searches that start with the words so far and find something.
    fn searches(&self, query: &Query, words: &[Word]) -> Vec<String> {
        let Some((last, front)) = words.split_last() else {
            return Vec::new();
        };
        let texts = |words: &[Word]| -> String {
            let texts: Vec<&str> = words.iter().map(|w| w.text.as_str()).collect();
            texts.join(" ")
        };
        let typed = texts(words);
        let phrases = self.search.phrases(&typed);
        let mut ideas: Vec<String> = phrases.iter().take(TRIED).map(|p| p.to_string()).collect();
        let front = texts(front);
        for w in self.search.completions(&last.text).into_iter().take(TRIED) {
            if !is_filler(w) {
                ideas.push(format!("{front} {w}").trim().to_string());
            }
        }
        // One form of a phrase is enough, and what is typed already is no idea.
        let mut said = HashSet::from([phrase_key(&text::words(&query.text))]);
        let mut out: Vec<String> = Vec::new();
        for idea in ideas {
            if out.len() == MOST_SEARCHES {
                break;
            }
            if !said.insert(phrase_key(&text::words(&idea))) {
                continue;
            }
            let found = self.find(&Query {
                text: idea.clone(),
                department: query.department.clone(),
                ..Query::default()
            });
            if !found.partial && found.sets.all.count() > 0 {
                out.push(idea);
            }
        }
        out
    }
}
