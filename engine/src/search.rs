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
//! the thing is: the head, "throw". When a word of the query names a kind of
//! product, only things that are this count, as long as there are any.

use crate::bits::Bits;
use crate::catalog::{AttributeKind, Catalog, Product};
use crate::order::sort_by;
use crate::text::{is_filler, stem, words};
use crate::trie::Trie;
use std::collections::{BTreeMap, HashMap, HashSet};

/// Weights are times ten, so that extra fields can add a little.
const NAME: u32 = 80;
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

/// One product in the list of a word.
#[derive(Debug, Clone, Copy)]
struct Posting {
    product: u32,
    weight: u32,
    /// The word says what the product is; otherwise it is only mentioned.
    head: bool,
    /// The word names the category of the product.
    category: bool,
}

/// Sorted by product.
type Postings = Vec<Posting>;

/// A text of a product that can be searched.
struct Field {
    words: Vec<String>,
    /// Places of the words that say what the thing is.
    heads: Vec<usize>,
    weight: u32,
    /// Synonyms count here. "Light" in a colour or a summary is not a lamp.
    synonyms: bool,
    category: bool,
}

/// Where a word was found in one product.
#[derive(Default)]
struct Hits {
    /// Weight and kind of field; one field counts once.
    fields: Vec<(u32, bool)>,
    head: bool,
    category: bool,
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
        self.head |= head;
        self.category |= head && field.category;
    }

    /// The best field counts in full, the others add a tenth.
    fn posting(&self, product: u32) -> Posting {
        let best = self.fields.iter().map(|f| f.0).max().unwrap_or(0);
        let all: u32 = self.fields.iter().map(|f| f.0).sum();
        let head = if self.head { HEAD } else { 0 };
        Posting {
            product,
            weight: best + (all - best) / 10 + head,
            head: self.head,
            category: self.category,
        }
    }
}

/// The place of the word that says what a thing is: the last one before a comma
/// or a word like "with". "Mirror with shelf" is a mirror, "desk lamp" is a lamp,
/// "wine glasses set of 4" are glasses.
fn head(text: &str) -> Option<usize> {
    const CUTS: [&str; 7] = ["with", "in", "of", "on", "for", "to", "from"];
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
        let kinds = kinds(catalog);
        for p in (0u32..).zip(&catalog.products) {
            s.add(catalog, &kinds, p);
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

    fn add(&mut self, catalog: &Catalog, kinds: &HashSet<String>, (i, p): (u32, &Product)) {
        // One word can be found in many fields, so collect first.
        let mut found: BTreeMap<u32, Hits> = BTreeMap::new();
        let mut in_groups: BTreeMap<u32, Hits> = BTreeMap::new();
        for field in fields(catalog, kinds, p) {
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
        let groups = |w: &str| self.groups.get(&stem(w));
        stem(a) == stem(b)
            || matches!((groups(a), groups(b)), (Some(a), Some(b)) if a.iter().any(|g| b.contains(g)))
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

    /// For every word the synonym groups of the phrases it is part of.
    fn meanings(&self, words: &[Word]) -> Vec<Vec<usize>> {
        let mut out = vec![Vec::new(); words.len()];
        let texts: Vec<String> = words.iter().map(|w| w.text.clone()).collect();
        for from in 0..texts.len() {
            for to in from + 1..=texts.len().min(from + LONGEST_PHRASE) {
                if let Some(groups) = self.groups.get(&phrase_key(&texts[from..to])) {
                    for word in &mut out[from..to] {
                        word.extend(groups);
                    }
                }
            }
        }
        out
    }

    /// Repair words that nothing in the store is called: one mistake in words of
    /// 4 to 7 letters, two in longer ones.
    pub fn repair(&self, words: &mut [Word]) {
        let meanings = self.meanings(words);
        let count = words.len();
        for (i, word) in words.iter_mut().enumerate() {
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
                || !self.exact(&word.text).is_empty()
                || !self.longer(&word.text, i + 1 == count).is_empty()
            {
                continue;
            }
            let first = word.text.chars().next();
            let near = self.trie.near(&word.text, max).into_iter();
            let best = near
                .map(|(id, mistakes)| (mistakes, &self.written[id as usize]))
                .filter(|(_, w)| w.text.chars().count() > 2)
                .filter(|(_, w)| w.use_ > 0 || self.groups.contains_key(&stem(&w.text)))
                .min_by_key(|(mistakes, w)| {
                    let other_start = w.text.chars().next() != first;
                    (*mistakes, other_start, u32::MAX - w.use_, &w.text)
                });
            if let Some((_, w)) = best {
                word.text = w.text.clone();
                word.repaired = true;
            }
        }
    }

    /// The products that have all the words, or the most of them.
    pub fn matches(&self, words: &[Word]) -> Matches {
        let words = &words[..words.len().min(MOST_WORDS)];
        // "Sofa": things that are sofas. "Sofa throw": no sofa is a throw, so
        // things that only mention a sofa count as well.
        let strict = self.count(words, true);
        if strict.partial {
            let loose = self.count(words, false);
            if !loose.partial {
                return loose;
            }
        }
        strict
    }

    /// Count the words of every product. With `strict` a word that names a kind of
    /// product only counts for products of this kind.
    fn count(&self, words: &[Word], strict: bool) -> Matches {
        let meanings = self.meanings(words);
        let mut scores = vec![0u32; self.size];
        let mut found = vec![0u8; self.size];
        // Products of a kind that the query names.
        let mut of_kind = Bits::none(self.size);
        // The best match of the current word, for the products in `touched`.
        let mut best = vec![(0u32, false); self.size];
        let mut touched: Vec<u32> = Vec::new();
        let mut needed = 0;
        for (i, word) in words.iter().enumerate() {
            if is_filler(&word.text) {
                continue;
            }
            needed += 1;
            let exact = self.exact(&word.text);
            let exact_kind = exact.iter().any(|p| p.category);
            let mut same = meanings[i].iter().map(|&g| &self.group_postings[g]);
            let names_kind = exact_kind || same.any(|list| list.iter().any(|p| p.category));
            let mut offer = |postings: &[Posting], certainty: u32| {
                let certainty = if word.repaired {
                    certainty * REPAIRED / 100
                } else {
                    certainty
                };
                for p in postings {
                    let slot = &mut best[p.product as usize];
                    if slot.0 == 0 {
                        touched.push(p.product);
                    }
                    slot.0 = slot.0.max(p.weight * certainty);
                    slot.1 |= p.head;
                }
            };
            offer(exact, EXACT);
            for &g in &meanings[i] {
                offer(&self.group_postings[g], SYNONYM);
            }
            // A word that is complete is not the start of another one: "cup" is
            // not a cupboard and "bed" is not bedding.
            if !names_kind {
                for (term, certainty) in self.longer(&word.text, i + 1 == words.len()) {
                    offer(&self.postings[term as usize], certainty);
                }
            }
            for p in touched.drain(..) {
                let (points, head) = std::mem::take(&mut best[p as usize]);
                if head || !strict || !names_kind {
                    scores[p as usize] += points;
                    found[p as usize] += 1;
                }
                if head && exact_kind {
                    of_kind.set(p, true);
                }
            }
        }
        let most = found.iter().copied().max().unwrap_or(0);
        let mut bits = Bits::none(self.size);
        for (p, &n) in (0u32..).zip(&found) {
            bits.set(p, n == most && (n > 0 || needed == 0));
        }
        // "Earrings for women" when no earring says for whom: earrings are a
        // better answer than other things for women.
        if most < needed && bits.meets(&of_kind) {
            bits.and(&of_kind);
        }
        let terms: Vec<Option<u32>> = words
            .iter()
            .filter(|w| !is_filler(&w.text))
            .map(|w| self.known_term(&w.text))
            .collect();
        if terms.len() > 1 {
            for p in bits.iter() {
                let run = longest_run(&terms, &self.names[p as usize]);
                scores[p as usize] += run.saturating_sub(1) as u32 * PHRASE;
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

/// Words that alone name a category, such as "rugs" and "office".
fn kinds(catalog: &Catalog) -> HashSet<String> {
    let parts = catalog
        .categories
        .iter()
        .flat_map(|c| c.name.split(" and "));
    let single = parts.map(words).filter(|w| w.len() == 1);
    single.flatten().map(|w| stem(&w)).collect()
}

/// All texts of a product with their weight.
fn fields(catalog: &Catalog, kinds: &HashSet<String>, p: &Product) -> Vec<Field> {
    let category = &catalog.categories[p.category];
    let department = &catalog.departments[category.department];
    let plain = |text: &str, weight: u32| Field {
        words: words(text),
        heads: Vec::new(),
        weight,
        synonyms: false,
        category: false,
    };
    let named = |text: &str, weight: u32, category: bool| Field {
        heads: head(text).into_iter().collect(),
        synonyms: true,
        category,
        ..plain(text, weight)
    };
    let mut out = vec![
        named(&p.name, NAME, false),
        plain(&p.maker, MAKER),
        plain(&p.summary, SUMMARY),
    ];
    // "Handles and knobs" are two kinds.
    out.extend(
        category
            .name
            .split(" and ")
            .map(|part| named(part, CATEGORY, true)),
    );
    // A clock from "Rugs and decor" is decor, but it is not a rug.
    let mut whole = plain(&department.name, DEPARTMENT);
    whole
        .words
        .retain(|w| !kinds.contains(&stem(w)) || category.name == department.name);
    whole.heads = (0..whole.words.len()).collect();
    out.push(whole);
    out.extend(p.keywords.iter().map(|k| named(k, KEYWORD, false)));
    out.extend(p.materials.iter().map(|m| plain(m, MATERIAL)));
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
        let kinds = kinds(catalog);
        let products = (0u32..).zip(&catalog.products);
        let found = products.filter(|(_, p)| fields(catalog, &kinds, p).iter().any(&has));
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
