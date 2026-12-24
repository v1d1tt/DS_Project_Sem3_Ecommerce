//! Search by words.
//!
//! An inverted index maps every word stem to a sorted list of products with a
//! weight. The trie knows every word as it is written, for prefixes and typing
//! mistakes. Synonym groups have lists of their own, so "couch" costs the same
//! as "sofa".
//!
//! A product gets points for each word of the query: the weight of the field the
//! word was found in, times how sure the match is (exact, prefix, synonym,
//! repaired).
//!
//! A "sofa throw" is not a sofa. So the index knows which word of a name says what
//! the thing is: the head, "throw". It reads a query the same way: the last word
//! that names a thing is what the shopper asks for, and only things that are this
//! count, as long as there are any.

use crate::bits::Bits;
use crate::catalog::{AttributeKind, Catalog, Product};
use crate::order::sort_by;
use crate::text::{is_filler, stem, words};
use crate::trie::Trie;
use std::collections::{BTreeMap, HashMap, HashSet};

/// Weights are times ten, so that extra fields can add a little.
const NAME: u32 = 80;
/// A word of the name after the head: "shelf" in "Mirror with shelf".
const DETAIL: u32 = 40;
const CATEGORY: u32 = 60;
const KEYWORD: u32 = 50;
const MAKER: u32 = 50;
const COLOUR: u32 = 40;
const MATERIAL: u32 = 30;
const DEPARTMENT: u32 = 30;
const ATTRIBUTE: u32 = 30;
const SUMMARY: u32 = 10;
/// Added when the word says what the thing is.
const HEAD: u32 = 20;
/// Added when the word alone is the name of the category. More than a best seller
/// gets, so "bed" shows the category "Beds" before "Pet beds".
const ALONE: u32 = 10;

/// How sure a match is, in percent. A prefix gets a little more the more of the
/// word is there.
const EXACT: u32 = 100;
const PREFIX: u32 = 60;
const PREFIX_WHOLE: u32 = 10;
const SYNONYM: u32 = 45;
const REPAIRED: u32 = 30;

/// Points for each further word that follows the last one in the name.
const PHRASE: u32 = 30 * EXACT;
/// The longest synonym, in words.
const LONGEST_PHRASE: usize = 3;
/// A shopper does not type more words than this; a pasted page does.
const MOST_WORDS: usize = 16;
/// A product with less than this part of the best points only mentions the words.
const PASSING: u32 = 5;
/// After one of these words a text says more about a thing, not what it is.
const CUTS: [&str; 7] = ["with", "in", "of", "on", "for", "to", "from"];

/// One product in the list of a word.
#[derive(Debug, Clone, Copy)]
struct Posting {
    product: u32,
    weight: u32,
    /// The word says what the product is; otherwise it is only mentioned.
    head: bool,
    /// It says so in the name of the product or of its category. Then the word
    /// names a thing in every query.
    names: bool,
    /// The category is called so, not only this product.
    category: bool,
}

/// Sorted by product.
type Postings = Vec<Posting>;
/// Lists of products, each with how sure the match is.
type Lists<'a> = Vec<(&'a [Posting], u32)>;

/// A text of a product that can be searched.
struct Field {
    words: Vec<String>,
    /// Places of the words that say what the thing is.
    heads: Vec<usize>,
    weight: u32,
    /// Synonyms count here. "Light" in a colour or a summary is not a lamp.
    synonyms: bool,
    /// The name of the product or of its category.
    names: bool,
    category: bool,
    /// The head is the only word.
    alone: bool,
}

/// Where a word was found in one product.
#[derive(Default)]
struct Hits {
    /// Weight and kind of field; one field counts once.
    fields: Vec<(u32, bool)>,
    /// The best weight of a field where the word is the head.
    head: Option<u32>,
    names: bool,
    category: bool,
    alone: bool,
}

/// A word as it is written in the catalogue or in a synonym.
#[derive(Debug, Clone)]
struct Written {
    text: String,
    term: u32,
    /// How much of the store is about this word; the better one of two equally
    /// good repairs.
    use_: u32,
}

/// One word of a query.
#[derive(Debug, Clone)]
pub struct Word {
    pub text: String,
    /// Place in the text of the shopper, in bytes.
    pub start: usize,
    pub end: usize,
    /// Repaired from a typing mistake.
    pub repaired: bool,
}

/// The products that match some words.
#[derive(Debug, Clone)]
pub struct Matches {
    pub bits: Bits,
    /// Points of every product; 0 without a match.
    pub scores: Vec<u32>,
    /// True when no product has all the words, so these have the most.
    pub partial: bool,
}

/// The search index.
#[derive(Debug, Clone)]
pub struct Search {
    size: usize,
    terms: HashMap<String, u32>,
    postings: Vec<Postings>,
    written: Vec<Written>,
    trie: Trie,
    /// A synonym, as stems with spaces, to its groups.
    groups: HashMap<String, Vec<usize>>,
    group_postings: Vec<Postings>,
    /// The terms of every product name, in order.
    names: Vec<Vec<u32>>,
    /// Two neighbours in a name, the second one not at its end: in "red sun
    /// canvas" the word "red" belongs to the name, in "red canvas" it is a colour.
    inside_names: HashSet<(u32, u32)>,
    /// Phrases that a shopper may want to search for, with their use.
    phrases: Vec<(String, u32)>,
    phrase_trie: Trie,
}

/// Two phrases with the same key say the same: "dining chair", "Dining chairs".
pub fn phrase_key(words: &[String]) -> String {
    let stems: Vec<String> = words.iter().map(|w| stem(w)).collect();
    stems.join(" ")
}

impl Hits {
    fn add(&mut self, field: &Field, head: bool) {
        let kind = (field.weight, field.synonyms);
        if !self.fields.contains(&kind) {
            self.fields.push(kind);
        }
        if head {
            self.head = self.head.max(Some(field.weight));
            self.names |= field.names;
            self.category |= field.category;
            self.alone |= field.alone;
        }
    }

    /// The best field counts in full, the others add a tenth.
    fn posting(&self, product: u32) -> Posting {
        let best = self.fields.iter().map(|f| f.0).max().unwrap_or(0);
        let all: u32 = self.fields.iter().map(|f| f.0).sum();
        let head = self.head.map_or(0, |weight| weight + HEAD);
        let alone = if self.alone { ALONE } else { 0 };
        Posting {
            product,
            weight: best.max(head) + (all - best) / 10 + alone,
            head: self.head.is_some(),
            names: self.names,
            category: self.category,
        }
    }
}

/// The place of the word that says what a thing is: the last one before a comma
/// or a word like "with". "Mirror with shelf" is a mirror, "desk lamp" is a lamp,
/// "wine glasses set of 4" are glasses.
fn head(text: &str) -> Option<usize> {
    const COUNTS: [&str; 5] = ["set", "pair", "pack", "kit", "piece"];
    let main = words(text.split(',').next().unwrap_or(text));
    let cut = main.iter().position(|w| CUTS.contains(&w.as_str()));
    let main = &main[..cut.unwrap_or(main.len())];
    let says = |w: &String| {
        !COUNTS.contains(&stem(w).as_str()) && !w.starts_with(|c: char| c.is_ascii_digit())
    };
    main.iter().rposition(says)
}

impl Search {
    /// Read the whole catalogue once.
    pub fn new(catalog: &Catalog) -> Self {
        let mut s = Self {
            size: catalog.products.len(),
            terms: HashMap::new(),
            postings: Vec::new(),
            written: Vec::new(),
            trie: Trie::new(),
            groups: HashMap::new(),
            group_postings: vec![Vec::new(); catalog.synonyms.len()],
            names: Vec::with_capacity(catalog.products.len()),
            inside_names: HashSet::new(),
            phrases: Vec::new(),
            phrase_trie: Trie::new(),
        };
        for (g, group) in catalog.synonyms.iter().enumerate() {
            for phrase in group {
                let words = words(phrase);
                let of = s.groups.entry(phrase_key(&words)).or_default();
                if !of.contains(&g) {
                    of.push(g);
                }
                for w in &words {
                    s.term(w);
                }
            }
        }
        for c in &catalog.categories {
            s.phrase(&c.name, 0);
        }
        let kinds = Kinds::new(catalog, &s.groups);
        for (i, p) in (0u32..).zip(&catalog.products) {
            let fields = fields(catalog, &kinds, &s.groups, p);
            s.add(fields, i, p);
        }
        for w in &mut s.written {
            w.use_ = s.postings[w.term as usize].iter().map(|p| p.weight).sum();
        }
        s
    }

    /// The term of a written word; new words are stored.
    fn term(&mut self, word: &str) -> u32 {
        let term = *self.terms.entry(stem(word)).or_insert_with(|| {
            self.postings.push(Vec::new());
            self.postings.len() as u32 - 1
        });
        if self.trie.get(word).is_none() {
            self.trie.insert(word, self.written.len() as u32);
            self.written.push(Written {
                text: word.to_string(),
                term,
                use_: 0,
            });
        }
        term
    }

    fn phrase(&mut self, text: &str, use_: u32) {
        let text = words(text).join(" ");
        match self.phrase_trie.get(&text) {
            Some(i) => self.phrases[i as usize].1 += use_,
            None => {
                self.phrase_trie.insert(&text, self.phrases.len() as u32);
                self.phrases.push((text, use_));
            }
        }
    }

    fn add(&mut self, fields: Vec<Field>, i: u32, p: &Product) {
        // One word can be found in many fields, so collect first.
        let mut found: BTreeMap<u32, Hits> = BTreeMap::new();
        let mut in_groups: BTreeMap<u32, Hits> = BTreeMap::new();
        for field in fields {
            for (at, w) in field.words.iter().enumerate() {
                if !is_filler(w) {
                    let hits = found.entry(self.term(w)).or_default();
                    hits.add(&field, field.heads.contains(&at));
                }
            }
            let count = if field.synonyms { field.words.len() } else { 0 };
            for from in 0..count {
                for to in from + 1..=count.min(from + LONGEST_PHRASE) {
                    let groups = self.groups.get(&phrase_key(&field.words[from..to]));
                    for &g in groups.into_iter().flatten() {
                        let head = field.heads.contains(&(to - 1));
                        in_groups.entry(g as u32).or_default().add(&field, head);
                    }
                }
            }
        }
        for (term, hits) in found {
            self.postings[term as usize].push(hits.posting(i));
        }
        for (g, hits) in in_groups {
            self.group_postings[g as usize].push(hits.posting(i));
        }
        let kept = words(&p.name).into_iter().filter(|w| !is_filler(w));
        let name: Vec<u32> = kept.map(|w| self.term(&w)).collect();
        for (at, pair) in name.windows(2).enumerate() {
            if at + 2 < name.len() {
                self.inside_names.insert((pair[0], pair[1]));
            }
        }
        self.names.push(name);
        for k in &p.keywords {
            self.phrase(k, 1);
        }
    }

    fn known_term(&self, word: &str) -> Option<u32> {
        self.terms.get(&stem(word)).copied()
    }

    /// Do these two words stand together inside a product name?
    pub fn inside_name(&self, first: &str, second: &str) -> bool {
        match (self.known_term(first), self.known_term(second)) {
            (Some(a), Some(b)) => self.inside_names.contains(&(a, b)),
            _ => false,
        }
    }

    /// Do these two words mean the same: same stem or one synonym group?
    pub fn same_meaning(&self, a: &str, b: &str) -> bool {
        same_meaning(&self.groups, a, b)
    }

    /// Products with exactly this word.
    fn exact(&self, word: &str) -> &[Posting] {
        match self.known_term(word) {
            Some(t) => &self.postings[t as usize],
            None => &[],
        }
    }

    /// Terms of longer words that start with this one, with the certainty.
    fn longer(&self, word: &str, last: bool) -> Vec<(u32, u32)> {
        let letters = word.chars().count();
        if (letters < 3 && !last) || word.starts_with(|c: char| c.is_ascii_digit()) {
            return Vec::new();
        }
        let own = self.known_term(word);
        let mut out: Vec<(u32, u32)> = Vec::new();
        for id in self.trie.under(word) {
            let w = &self.written[id as usize];
            if Some(w.term) != own && !self.postings[w.term as usize].is_empty() {
                let whole = letters * PREFIX_WHOLE as usize / w.text.chars().count().max(1);
                out.push((w.term, PREFIX + whole as u32));
            }
        }
        out
    }

    /// "Barstools" is "bar stools" when a thing in the store is a stool and has
    /// the word "bar".
    fn split(&self, word: &str) -> Option<usize> {
        let shared = |at: usize| {
            let (first, second) = (self.exact(&word[..at]), self.exact(&word[at..]));
            let things = second.iter().filter(|p| p.head);
            let both = |p: &&Posting| {
                first
                    .binary_search_by_key(&p.product, |f| f.product)
                    .is_ok()
            };
            things.filter(both).count()
        };
        let places = (3..word.len().saturating_sub(2)).filter(|_| word.is_ascii());
        let best = places.map(|at| (shared(at), at)).max()?;
        (best.0 > 0).then_some(best.1)
    }

    /// For every word the synonym groups of the phrases it is part of.
    fn meanings(&self, words: &[Word]) -> Vec<Vec<usize>> {
        let mut out = vec![Vec::new(); words.len()];
        let texts: Vec<String> = words.iter().map(|w| w.text.clone()).collect();
        for from in 0..texts.len() {
            for to in from + 1..=texts.len().min(from + LONGEST_PHRASE) {
                // "Night stand" is written "nightstand" in the list.
                let whole = self.groups.get(&stem(&texts[from..to].concat()));
                let groups = self.groups.get(&phrase_key(&texts[from..to])).or(whole);
                for word in &mut out[from..to] {
                    word.extend(groups.into_iter().flatten());
                }
            }
        }
        out
    }

    /// The products with the word that this one and a neighbour make together:
    /// "book case" for "bookcase".
    fn joined(&self, words: &[Word], i: usize) -> Vec<&[Posting]> {
        let pairs = [i.checked_sub(1).map(|before| (before, i)), Some((i, i + 1))];
        let pairs = pairs.into_iter().flatten();
        let texts = pairs.filter_map(|(a, b)| Some((words.get(a)?, words.get(b)?)));
        let texts = texts.filter(|(a, b)| !is_filler(&a.text) && !is_filler(&b.text));
        let lists = texts.map(|(a, b)| self.exact(&format!("{}{}", a.text, b.text)));
        lists.filter(|list| !list.is_empty()).collect()
    }

    /// Repair words that nothing in the store is called: one mistake in words of
    /// 4 to 7 letters, two in longer ones. Two words without a space get one.
    pub fn repair(&self, words: &mut Vec<Word>) {
        let meanings = self.meanings(words);
        let count = words.len();
        let joined: Vec<bool> = (0..count)
            .map(|i| !self.joined(words, i).is_empty())
            .collect();
        let mut splits = Vec::new();
        for (i, word) in words.iter_mut().enumerate().take(MOST_WORDS) {
            let letters = word.text.chars().count();
            let max = match letters {
                0..4 => continue,
                4..8 => 1,
                8..40 => 2,
                _ => continue,
            };
            if is_filler(&word.text)
                || word.text.starts_with(|c: char| c.is_ascii_digit())
                || !meanings[i].is_empty()
                || joined[i]
                || !self.exact(&word.text).is_empty()
                || !self.longer(&word.text, i + 1 == count).is_empty()
            {
                continue;
            }
            // A folded accent has another length than the letter: no place to split.
            let plain = word.end - word.start == word.text.len();
            if let Some(at) = self.split(&word.text).filter(|_| plain) {
                splits.push((i, at));
                continue;
            }
            let first = word.text.chars().next();
            let near = self.trie.near(&word.text, max).into_iter();
            let best = near
                .map(|(id, mistakes)| (mistakes, &self.written[id as usize]))
                .filter(|(_, w)| w.text.chars().count() > 2)
                .filter(|(_, w)| w.use_ > 0 || self.groups.contains_key(&stem(&w.text)))
                .map(|(mistakes, w)| (mistakes, w.text.chars().next() != first, w))
                // Few people miss the first letter: "drill" is not "grill".
                .filter(|(mistakes, other_start, _)| !other_start || (letters > 7 && *mistakes < 2))
                .min_by_key(|(mistakes, other_start, w)| {
                    (*mistakes, *other_start, u32::MAX - w.use_, &w.text)
                });
            if let Some((_, _, w)) = best {
                word.text = w.text.clone();
                word.repaired = true;
            }
        }
        for (i, at) in splits.into_iter().rev() {
            let mut second = words[i].clone();
            second.text = words[i].text.split_off(at);
            second.start += at;
            words[i].end = second.start;
            words.insert(i + 1, second);
        }
    }

    /// The products that have all the words, or the most of them.
    pub fn matches(&self, words: &[Word]) -> Matches {
        let words = &words[..words.len().min(MOST_WORDS)];
        let lists = self.lists(words);
        let asked = asked(words, &lists);
        let found = self.count(words, &lists, asked, true);
        // "Lamp shelf": no shelf mentions a lamp, but a lamp has a shelf.
        if found.partial && asked.is_some() {
            let other = self.count(words, &lists, asked, false);
            if !other.partial {
                return other;
            }
        }
        // "Yoga block": the only block is for knives, but there is a category for
        // yoga, and that is closer.
        let category = |i: usize| {
            lists[i]
                .iter()
                .any(|(list, _)| list.iter().any(|p| p.category))
        };
        if found.partial && asked.is_some_and(|i| !category(i)) {
            let wider = (0..words.len()).find(|&i| category(i));
            if let Some(i) = wider {
                let found = self.count(&words[i..=i], &lists[i..=i], Some(0), true);
                return Matches {
                    partial: true,
                    ..found
                };
            }
        }
        found
    }

    /// For every word the lists of products, each with how sure the match is.
    /// Small words have none.
    fn lists(&self, words: &[Word]) -> Vec<Lists<'_>> {
        let meanings = self.meanings(words);
        let one = |(i, word): (usize, &Word)| {
            if is_filler(&word.text) {
                return Lists::new();
            }
            let same = meanings[i]
                .iter()
                .map(|&g| (&self.group_postings[g][..], SYNONYM));
            let joined = self.joined(words, i).into_iter().map(|list| (list, EXACT));
            let mut lists: Lists = [(self.exact(&word.text), EXACT)]
                .into_iter()
                .chain(joined)
                .chain(same)
                .collect();
            // A word that names a thing is complete: "cup" is not a cupboard and
            // "pan" is not a panel.
            if !names_a_thing(&lists) {
                let longer = self.longer(&word.text, i + 1 == words.len()).into_iter();
                lists.extend(longer.map(|(term, sure)| (&self.postings[term as usize][..], sure)));
            }
            if word.repaired {
                lists.iter_mut().for_each(|l| l.1 = l.1 * REPAIRED / 100);
            }
            lists
        };
        words.iter().enumerate().map(one).collect()
    }

    /// Count the words of every product. Of the word that the shopper asks for,
    /// only things that are this count. Without `strict` it is enough that a name,
    /// a keyword or a material says it, if another word says what the thing is or
    /// the name has the word: a pendant for a "dining table" is no "glass table".
    fn count(
        &self,
        words: &[Word],
        lists: &[Lists],
        asked: Option<usize>,
        strict: bool,
    ) -> Matches {
        let mut scores = vec![0u32; self.size];
        let mut found = vec![0u8; self.size];
        // The things that the shopper asks for.
        let mut of_kind = Bits::none(self.size);
        // The best match of the current word, for the products in `touched`.
        let mut best = vec![(0u32, false); self.size];
        let mut touched: Vec<u32> = Vec::new();
        let mut is_named = Bits::none(self.size);
        let needed = words.iter().filter(|w| !is_filler(&w.text)).count() as u8;
        for (i, lists) in lists.iter().enumerate() {
            let is_asked = asked == Some(i);
            for (postings, sure) in lists {
                for p in *postings {
                    if p.head {
                        is_named.set(p.product, true);
                    }
                    let slot = &mut best[p.product as usize];
                    if slot.0 == 0 {
                        touched.push(p.product);
                    }
                    slot.0 = slot.0.max(p.weight * sure);
                    slot.1 |= if strict { p.head } else { p.weight > SUMMARY };
                }
            }
            for p in touched.drain(..) {
                let (points, counts) = std::mem::take(&mut best[p as usize]);
                if counts || !is_asked {
                    scores[p as usize] += points;
                    found[p as usize] += 1;
                }
                if counts && is_asked {
                    of_kind.set(p, true);
                }
            }
        }
        if let Some(asked) = asked.filter(|_| !strict) {
            let term = self.known_term(&words[asked].text);
            let says = |p: u32| self.names[p as usize].iter().any(|t| Some(*t) == term);
            for p in of_kind.clone().iter() {
                of_kind.set(p, is_named.has(p) || says(p));
            }
        }
        // "Gaming chair" when no chair is for games: a chair is a better answer
        // than a gaming mouse.
        let any = of_kind.count() == 0;
        let of = |p: u32| any || of_kind.has(p);
        let counts = (0u32..).zip(&found).filter(|&(p, _)| of(p));
        let most = counts.map(|(_, &n)| n).max().unwrap_or(0);
        let mut bits = Bits::none(self.size);
        for (p, &n) in (0u32..).zip(&found) {
            bits.set(p, n == most && (n > 0 || needed == 0) && of(p));
        }
        let terms = words.iter().filter(|w| !is_filler(&w.text));
        let terms: Vec<Option<u32>> = terms.map(|w| self.known_term(&w.text)).collect();
        if terms.len() > 1 {
            for p in bits.iter() {
                let run = longest_run(&terms, &self.names[p as usize]);
                scores[p as usize] += run.saturating_sub(1) as u32 * PHRASE;
            }
        }
        // A cooker with "weights" in its text is no answer next to dumbbells.
        let top = bits.iter().map(|p| scores[p as usize]).max().unwrap_or(0);
        for (p, &points) in (0u32..).zip(&scores) {
            if points * PASSING < top {
                bits.set(p, false);
            }
        }
        Matches {
            bits,
            scores,
            partial: most < needed && most > 0,
        }
    }

    /// Words of the store that start with `prefix`, most used first.
    pub fn completions(&self, prefix: &str) -> Vec<&str> {
        let ids = self.trie.under(prefix);
        let mut words: Vec<&Written> = ids.iter().map(|&i| &self.written[i as usize]).collect();
        words.retain(|w| w.use_ > 0);
        sort_by(&mut words, &|a, b| {
            let by_use = b.use_.cmp(&a.use_);
            by_use.then((a.text.len(), &a.text).cmp(&(b.text.len(), &b.text)))
        });
        words.iter().map(|w| w.text.as_str()).collect()
    }

    /// Search phrases that start with `prefix`, most used first.
    pub fn phrases(&self, prefix: &str) -> Vec<&str> {
        let ids = self.phrase_trie.under(prefix);
        let mut found: Vec<&(String, u32)> =
            ids.iter().map(|&i| &self.phrases[i as usize]).collect();
        sort_by(&mut found, &|a, b| {
            b.1.cmp(&a.1)
                .then((a.0.len(), &a.0).cmp(&(b.0.len(), &b.0)))
        });
        found.iter().map(|(text, _)| text.as_str()).collect()
    }
}

/// Do these two words mean the same: same stem or one synonym group?
fn same_meaning(groups: &HashMap<String, Vec<usize>>, a: &str, b: &str) -> bool {
    let of = |w: &str| groups.get(&stem(w));
    stem(a) == stem(b)
        || matches!((of(a), of(b)), (Some(a), Some(b)) if a.iter().any(|g| b.contains(g)))
}

/// Does a product or a category have this word as its name?
fn names_a_thing(lists: &Lists) -> bool {
    lists.iter().any(|(list, _)| list.iter().any(|p| p.names))
}

/// The word that says what the shopper asks for: the last one that names a thing,
/// "cushion" in "chair cushion" and "fan" in "fan with light".
fn asked(words: &[Word], lists: &[Lists]) -> Option<usize> {
    let cut = words.iter().position(|w| CUTS.contains(&w.text.as_str()));
    let cut = cut.unwrap_or(words.len());
    // "Living" in "living room rug" and "office" in "home office" name a room.
    let text = |i: usize| words.get(i).map_or("", |w| w.text.as_str());
    let room =
        |i: usize| text(i + 1) == "room" || i > 0 && [text(i - 1), text(i)] == ["home", "office"];
    let names = |&i: &usize| names_a_thing(&lists[i]) && !room(i);
    let last = |from: usize, to: usize| (from..to).rev().find(names);
    last(0, cut).or_else(|| last(cut, words.len()))
}

/// The kinds of things that the names of the categories say.
struct Kinds {
    /// Words that alone name a category, such as "rugs" and "office".
    alone: HashSet<String>,
    /// For every category the parts of its name, and if a product of it is called
    /// so. No product is a "Storage", so this part stands for the whole category.
    parts: Vec<Vec<(String, bool)>>,
}

impl Kinds {
    fn new(catalog: &Catalog, groups: &HashMap<String, Vec<usize>>) -> Self {
        let mut alone = HashSet::new();
        let mut all = Vec::new();
        for (i, c) in catalog.categories.iter().enumerate() {
            let mut parts = Vec::new();
            for part in c.name.split(" and ") {
                if let [word] = &words(part)[..] {
                    alone.insert(stem(word));
                }
                let mut products = catalog.products.iter().filter(|p| p.category == i);
                let called = products.any(|p| same_thing(groups, &p.name, part));
                parts.push((part.to_string(), called));
            }
            all.push(parts);
        }
        Self { alone, parts: all }
    }
}

/// Do two names say the same thing: "Faux fur throw" and "throws"?
fn same_thing(groups: &HashMap<String, Vec<usize>>, a: &str, b: &str) -> bool {
    let thing = |text: &str| Some(words(text).swap_remove(head(text)?));
    matches!((thing(a), thing(b)), (Some(a), Some(b)) if same_meaning(groups, &a, &b))
}

/// All texts of a product with their weight.
fn fields(
    catalog: &Catalog,
    kinds: &Kinds,
    groups: &HashMap<String, Vec<usize>>,
    p: &Product,
) -> Vec<Field> {
    let category = &catalog.categories[p.category];
    let department = &catalog.departments[category.department];
    let plain = |text: &str, weight: u32| Field {
        words: words(text),
        heads: Vec::new(),
        weight,
        synonyms: false,
        names: false,
        category: false,
        alone: false,
    };
    let named = |text: &str, weight: u32| Field {
        heads: head(text).into_iter().collect(),
        synonyms: true,
        ..plain(text, weight)
    };
    let mut name = Field {
        names: true,
        ..named(&p.name, NAME)
    };
    let end = name.heads.first().map_or(name.words.len(), |at| at + 1);
    let detail = plain(&name.words.split_off(end).join(" "), DETAIL);
    let mut out = vec![
        name,
        Field {
            synonyms: true,
            ..detail
        },
        plain(&p.maker, MAKER),
        plain(&p.summary, SUMMARY),
    ];
    // "Pillows and throws" are two kinds. The name says which one this is, or
    // else the keywords; a jug under "Glasses and mugs" is none of them.
    let parts = &kinds.parts[p.category];
    let is = |text: &str, part: &str| same_thing(groups, text, part);
    let by_name = parts.iter().any(|(part, _)| is(&p.name, part));
    for (part, called) in parts {
        let of = match by_name {
            _ if parts.len() == 1 || !called => true,
            true => is(&p.name, part),
            false => p.keywords.iter().any(|k| is(k, part)),
        };
        let field = named(part, CATEGORY);
        out.push(Field {
            heads: if of { field.heads } else { Vec::new() },
            names: true,
            category: true,
            alone: field.words.len() == 1,
            ..field
        });
    }
    // A clock from "Rugs and decor" is decor, but it is not a rug.
    // "Jewelry" is the department "Jewellery", but not every bag is luggage.
    let mut whole = Field {
        synonyms: !department.name.contains(" and "),
        ..plain(&department.name, DEPARTMENT)
    };
    whole
        .words
        .retain(|w| !kinds.alone.contains(&stem(w)) || category.name == department.name);
    whole.heads = (0..whole.words.len()).collect();
    out.push(whole);
    out.extend(p.keywords.iter().map(|k| named(k, KEYWORD)));
    out.extend(p.materials.iter().map(|m| Field {
        synonyms: true,
        ..plain(m, MATERIAL)
    }));
    for c in &p.colours {
        out.push(plain(&format!("{} {}", c.name, c.family), COLOUR));
    }
    for a in &catalog.attributes {
        if let Some(v) = p.attributes.get(&a.id) {
            let unit = match a.kind {
                AttributeKind::Choice => "",
                AttributeKind::Number => &a.name,
                AttributeKind::Cm => "cm",
                AttributeKind::Litre => "litre",
                AttributeKind::Kg => "kg",
            };
            let mut field = plain(&format!("{} {unit}", v.text()), ATTRIBUTE);
            field.synonyms = a.kind == AttributeKind::Choice;
            out.push(field);
        }
    }
    out
}

/// The most words of the query that follow each other in the name.
fn longest_run(query: &[Option<u32>], name: &[u32]) -> usize {
    let mut best = 0;
    for from in 0..query.len() {
        for start in 0..name.len() {
            let pairs = query[from..].iter().zip(&name[start..]);
            best = best.max(pairs.take_while(|(q, n)| **q == Some(**n)).count());
        }
    }
    best
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    use std::sync::LazyLock;

    static STORE: LazyLock<(Catalog, Search)> = LazyLock::new(|| {
        let text = include_str!("../tests/data/catalog.json");
        let catalog = Catalog::from_json(text).unwrap();
        let search = Search::new(&catalog);
        (catalog, search)
    });

    /// The reference: read all texts of all products again.
    fn scan(catalog: &Catalog, has: impl Fn(&Field) -> bool) -> Vec<u32> {
        let groups = &STORE.1.groups;
        let kinds = Kinds::new(catalog, groups);
        let products = (0u32..).zip(&catalog.products);
        let found = products.filter(|(_, p)| fields(catalog, &kinds, groups, p).iter().any(&has));
        found.map(|(i, _)| i).collect()
    }

    fn places(postings: &[Posting]) -> Vec<u32> {
        postings.iter().map(|p| p.product).collect()
    }

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(80))]
        #[test]
        fn the_lists_match_a_scan_of_all_texts(word in any::<prop::sample::Index>(), cut in 1usize..9) {
            let (catalog, search) = &*STORE;
            let word = &word.get(&search.written).text;
            let want = scan(catalog, |f| f.words.iter().any(|w| !is_filler(w) && stem(w) == stem(word)));
            // The scan goes from the first product to the last, so this also says
            // that a list is sorted.
            prop_assert_eq!(places(search.exact(word)), want);

            // The start of a word, or the word itself.
            let start: String = word.chars().take(cut).collect();
            if !start.starts_with(|c: char| c.is_ascii_digit()) {
                let own = places(search.exact(&start));
                let mut found: Vec<u32> = search.longer(&start, true).iter()
                    .flat_map(|(term, _)| places(&search.postings[*term as usize]))
                    .chain(own)
                    .collect();
                found.sort_unstable();
                found.dedup();
                // A list belongs to a stem, so all forms of a word count together.
                let stems: HashSet<String> = search.written.iter()
                    .filter(|w| w.text.starts_with(&start) || stem(&w.text) == stem(&start))
                    .map(|w| stem(&w.text))
                    .collect();
                let want = scan(catalog, |f| f.words.iter().any(|w| !is_filler(w) && stems.contains(&stem(w))));
                prop_assert_eq!(found, want);
            }
        }

        #[test]
        fn a_synonym_finds_the_same_as_every_word_of_its_group(group in any::<prop::sample::Index>()) {
            let (catalog, search) = &*STORE;
            let g = group.index(catalog.synonyms.len());
            let phrases: Vec<String> = catalog.synonyms[g].iter().map(|p| format!(" {} ", phrase_key(&words(p)))).collect();
            let want = scan(catalog, |f| {
                let text = format!(" {} ", phrase_key(&f.words));
                f.synonyms && phrases.iter().any(|p| text.contains(p))
            });
            prop_assert_eq!(places(&search.group_postings[g]), want);
        }
    }
}
