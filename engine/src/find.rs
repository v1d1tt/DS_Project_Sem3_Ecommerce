//! From a query to a set of products: reads the text, repairs it, and adds the
//! limits it holds to the filters of the page.

use crate::bits::Bits;
use crate::catalog::Colour;
use crate::engine::Engine;
use crate::filters::{Key, Limits, Sets, sets};
use crate::limits::{Phrase, read};
use crate::order::sort_by;
use crate::search::Word;
use crate::text::{self, Kind, is_filler, tokens};
use crate::types::{Card, Correction, Query, Reading, ReadingKind, Sort};

/// A shopper does not type more than this; a pasted page does.
const MOST_BYTES: usize = 300;

/// What a query means, before it is cut into pages.
pub(crate) struct Found {
    pub limits: Limits,
    pub sort: Sort,
    pub sets: Sets,
    /// The products that match the words, in any department; none without words.
    pub matched: Option<Bits>,
    /// How well each product matches the words; none without words.
    pub scores: Option<Vec<u32>>,
    pub readings: Vec<Reading>,
    pub corrected: Vec<Correction>,
    pub partial: bool,
    /// The words that are left to search for.
    pub words: Vec<Word>,
}

/// A word that is a limit if that gives a result, and a plain word if not.
struct Maybe {
    kind: ReadingKind,
    value: String,
    bits: Bits,
    /// Its words, as places in the list of words.
    words: Vec<usize>,
    start: usize,
    end: usize,
}

/// Does a colour carry one of these values: its family or a word of its name?
fn is_colour(colour: &Colour, wanted: &dyn Fn(&str) -> bool) -> bool {
    wanted(&colour.family) || text::words(&colour.name).iter().any(|w| wanted(w))
}

impl Engine {
    /// What the text, the department and the filters of a query give.
    pub(crate) fn find(&self, query: &Query) -> Found {
        let text = &query.text[..query.text.floor_char_boundary(MOST_BYTES)];
        let tokens = tokens(text);
        let (whom, mut sure): (Vec<Phrase>, Vec<Phrase>) = read(&tokens, &|w| self.whom(w))
            .into_iter()
            .partition(|p| p.kind == ReadingKind::For);

        // A sort of the page is stronger than a word in the text. The word still
        // says nothing about a product, so it is taken out all the same.
        let mut words = Vec::new();
        let mut maybes: Vec<Maybe> = Vec::new();
        for (i, t) in tokens.iter().enumerate() {
            let inside = |p: &&Phrase| (p.tokens.0..p.tokens.1).contains(&i);
            if sure.iter().any(|p| inside(&p)) {
                continue;
            }
            let text = match &t.kind {
                Kind::Word(w) => w.clone(),
                Kind::Number(_) => text[t.start..t.end].replace(',', ""),
                Kind::Sign(_) => continue,
            };
            if let Some(p) = whom.iter().find(inside) {
                if p.tokens.0 == i {
                    let value = p.value.clone().unwrap_or_default();
                    maybes.push(Maybe {
                        kind: ReadingKind::For,
                        bits: self.for_whom(&value),
                        value,
                        words: Vec::new(),
                        start: t.start,
                        end: tokens[p.tokens.1 - 1].end,
                    });
                }
                if let Some(m) = maybes.last_mut() {
                    m.words.push(words.len());
                }
            }
            words.push(Word {
                text,
                start: t.start,
                end: t.end,
                repaired: false,
            });
        }
        if query.sort != Sort::Best {
            sure.retain(|p| p.kind != ReadingKind::Sort);
        }

        self.search.repair(&mut words);
        let corrected = words
            .iter()
            .filter(|w| w.repaired)
            .map(|w| Correction {
                from: text[w.start..w.end].to_string(),
                to: w.text.clone(),
            })
            .collect();
        self.read_colours(&words, &mut maybes);

        // A colour or "for women" is a limit when at least one product with all
        // the other words has it.
        let is_maybe = |i: usize, maybes: &[Maybe]| maybes.iter().any(|m| m.words.contains(&i));
        let without = |maybes: &[Maybe]| -> Vec<Word> {
            let kept = words
                .iter()
                .enumerate()
                .filter(|(i, _)| !is_maybe(*i, maybes));
            kept.map(|(_, w)| w.clone()).collect()
        };
        let mut kept = without(&maybes);
        let mut found = self.search.matches(&kept);
        let before = maybes.len();
        maybes.retain(|m| !found.partial && m.bits.meets(&found.bits));
        if maybes.len() < before {
            kept = without(&maybes);
            found = self.search.matches(&kept);
        }

        let mut limits = Limits {
            filters: query.filters.clone(),
            text: Vec::new(),
        };
        let mut sort = query.sort;
        let mut readings: Vec<(usize, Reading)> = Vec::new();
        let mut reading = |kind, from, to, value: Option<String>, start: usize, end: usize| {
            let reading = Reading {
                kind,
                label_from: from,
                label_to: to,
                value,
                phrase: text[start..end].to_string(),
                without: text::without(text, start, end),
            };
            readings.push((start, reading));
        };
        for p in sure {
            let ends = (p.from.unwrap_or(0), p.to.unwrap_or(u32::MAX));
            match p.kind {
                ReadingKind::Price => limits.text.push((Key::Price, ends)),
                ReadingKind::Width => limits.text.push((Key::Width, ends)),
                ReadingKind::Depth => limits.text.push((Key::Depth, ends)),
                ReadingKind::Height => limits.text.push((Key::Height, ends)),
                ReadingKind::Length => limits.text.push((Key::Longest, ends)),
                ReadingKind::Sale => limits.filters.sale = true,
                ReadingKind::Sort => sort = p.sort.unwrap_or(sort),
                ReadingKind::Colour | ReadingKind::For => {}
            }
            let (start, end) = (tokens[p.tokens.0].start, tokens[p.tokens.1 - 1].end);
            reading(p.kind, p.from, p.to, p.value, start, end);
        }
        for m in maybes {
            let values = match m.kind {
                ReadingKind::For => limits.filters.attributes.entry("for".into()).or_default(),
                _ => &mut limits.filters.colour,
            };
            if !values.contains(&m.value) {
                values.push(m.value.clone());
            }
            reading(m.kind, None, None, Some(m.value), m.start, m.end);
        }
        sort_by(&mut readings, &|a, b| a.0.cmp(&b.0));

        let mut base = self.in_department(query.department.as_deref());
        let searched = kept.iter().any(|w| !is_filler(&w.text));
        if searched {
            base.and(&found.bits);
        }
        Found {
            sets: sets(&self.catalog, &self.index, base, &limits),
            limits,
            sort,
            partial: found.partial,
            matched: searched.then_some(found.bits),
            scores: searched.then_some(found.scores),
            readings: readings.into_iter().map(|r| r.1).collect(),
            corrected,
            words: kept,
        }
    }

    /// The values of the attribute "for".
    fn for_values(&self) -> &[crate::index::Value] {
        let at = self.catalog.attributes.iter().position(|a| a.id == "for");
        at.map_or(&[], |i| &self.index.attributes[i].values.list)
    }

    /// "ladies" to "women", when the store has things for women.
    fn whom(&self, word: &str) -> Option<String> {
        let mut values = self.for_values().iter();
        let same = values.find(|v| !word.is_empty() && self.search.same_meaning(&v.id, word));
        same.map(|v| v.id.clone())
    }

    fn for_whom(&self, value: &str) -> Bits {
        let known = self.for_values().iter().find(|v| v.id == value);
        known.map_or_else(|| Bits::none(self.index.size), |v| v.bits.clone())
    }

    /// Find the words that may be colour limits.
    fn read_colours(&self, words: &[Word], maybes: &mut Vec<Maybe>) {
        for (i, word) in words.iter().enumerate() {
            if maybes.iter().any(|m| m.words.contains(&i)) {
                continue;
            }
            let Some((value, bits)) = self.colour_value(&word.text) else {
                continue;
            };
            // "Red sun canvas" is the name of a product, not a red thing.
            let next = words.get(i + 1);
            let before = i.checked_sub(1).map(|b| &words[b]);
            let named = next.is_some_and(|n| self.search.inside_name(&word.text, &n.text))
                || before.is_some_and(|b| self.search.inside_name(&b.text, &word.text));
            if named {
                continue;
            }
            // "Navy blue" is navy, not any blue.
            if let Some(shade) = maybes.last_mut().filter(|m| {
                m.words.last() == i.checked_sub(1).as_ref()
                    && m.kind == ReadingKind::Colour
                    && self.index.colour.get(&m.value).is_none()
            }) {
                shade.words.push(i);
                shade.end = word.end;
                continue;
            }
            // "Light blue" is a blue, not a lamp.
            const SHADES: [&str; 6] = ["light", "dark", "pale", "bright", "deep", "off"];
            let shade = before.is_some_and(|b| SHADES.contains(&b.text.as_str()));
            let first = i - usize::from(shade);
            maybes.push(Maybe {
                kind: ReadingKind::Colour,
                value,
                bits,
                words: (first..=i).collect(),
                start: words[first].start,
                end: word.end,
            });
        }
    }

    /// The colour that a word names: a family, or a colour name of one word that
    /// several products have. "Brass" and "steel" are materials first.
    fn colour_value(&self, word: &str) -> Option<(String, Bits)> {
        let mut families = self.index.colour.list.iter();
        if let Some(f) = families.find(|f| self.search.same_meaning(&f.id, word)) {
            return Some((f.id.clone(), f.bits.clone()));
        }
        let bits = self.index.colour_word.get(word)?;
        let known = self.colour_names.contains(word);
        known.then(|| (word.to_string(), bits.clone()))
    }

    /// The products of a department; all products without one.
    pub(crate) fn in_department(&self, department: Option<&str>) -> Bits {
        match department {
            None => Bits::all(self.index.size),
            Some(id) => {
                let known = self.index.department.get(id).cloned();
                known.unwrap_or_else(|| Bits::none(self.index.size))
            }
        }
    }

    /// A card with the colour in front that the shopper asked for.
    pub(crate) fn found_card(&self, found: &Found, product: u32) -> Card {
        let filter = &found.limits.filters.colour;
        let wanted = |colour: &str| {
            filter.iter().any(|f| f == colour) || found.words.iter().any(|w| w.text == colour)
        };
        self.catalog.card(product, &|c| is_colour(c, &wanted))
    }
}
