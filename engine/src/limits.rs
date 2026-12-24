//! Reads limits in the text of a search: "under $60", "max 1 m high",
//! "for women", "on sale", "cheapest".
//!
//! A shopper writes what a filter would say. This module only finds the phrases;
//! `find` decides about the ones that may also be plain words.

use crate::text::{Kind, Token, is_filler};
use crate::types::{ReadingKind, Sort};

/// A phrase that is a limit.
#[derive(Debug, Clone, PartialEq)]
pub struct Phrase {
    pub kind: ReadingKind,
    pub from: Option<u32>,
    pub to: Option<u32>,
    /// The attribute value or the sort.
    pub value: Option<String>,
    pub sort: Option<Sort>,
    /// First token and one past the last token.
    pub tokens: (usize, usize),
}

/// What a number measures: money, or millimetres per unit.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Unit {
    Dollar,
    Length(f64),
}

const FOOT: Unit = Unit::Length(304.8);
const INCH: Unit = Unit::Length(25.4);

/// "At most", "at least" or "about".
#[derive(Debug, Clone, Copy, PartialEq)]
enum Side {
    Most,
    Least,
    Near,
}

/// What the number after some words is, and the side that they name.
#[rustfmt::skip]
const BEFORE: [(&str, (Side, Option<ReadingKind>)); 36] = [
    ("less than", (Side::Most, None)),
    ("cheaper than", (Side::Most, None)),
    ("smaller than", (Side::Most, None)),
    ("up to", (Side::Most, None)),
    ("at most", (Side::Most, None)),
    ("under", (Side::Most, None)),
    ("below", (Side::Most, None)),
    ("max", (Side::Most, None)),
    ("maximum", (Side::Most, None)),
    ("within", (Side::Most, None)),
    ("budget", (Side::Most, None)),
    ("more than", (Side::Least, None)),
    ("bigger than", (Side::Least, None)),
    ("larger than", (Side::Least, None)),
    ("greater than", (Side::Least, None)),
    ("at least", (Side::Least, None)),
    ("starting at", (Side::Least, None)),
    ("starting from", (Side::Least, None)),
    ("over", (Side::Least, None)),
    ("above", (Side::Least, None)),
    ("from", (Side::Least, None)),
    ("min", (Side::Least, None)),
    ("minimum", (Side::Least, None)),
    ("about", (Side::Near, None)),
    ("around", (Side::Near, None)),
    ("approximately", (Side::Near, None)),
    ("roughly", (Side::Near, None)),
    ("narrower than", (Side::Most, Some(ReadingKind::Width))),
    ("wider than", (Side::Least, Some(ReadingKind::Width))),
    ("lower than", (Side::Most, Some(ReadingKind::Height))),
    ("higher than", (Side::Least, Some(ReadingKind::Height))),
    ("taller than", (Side::Least, Some(ReadingKind::Height))),
    ("shallower than", (Side::Most, Some(ReadingKind::Depth))),
    ("deeper than", (Side::Least, Some(ReadingKind::Depth))),
    ("shorter than", (Side::Most, Some(ReadingKind::Length))),
    ("longer than", (Side::Least, Some(ReadingKind::Length))),
];

/// The same behind a number: "$50 or less", "80 cm max".
const AFTER: [(&str, Side); 15] = [
    ("or less", Side::Most),
    ("or under", Side::Most),
    ("or below", Side::Most),
    ("or cheaper", Side::Most),
    ("or smaller", Side::Most),
    ("and under", Side::Most),
    ("max", Side::Most),
    ("maximum", Side::Most),
    ("or more", Side::Least),
    ("or over", Side::Least),
    ("or above", Side::Least),
    ("and up", Side::Least),
    ("and over", Side::Least),
    ("and above", Side::Least),
    ("min", Side::Least),
];

const UNITS: [(&str, Unit); 25] = [
    ("dollar", Unit::Dollar),
    ("dollars", Unit::Dollar),
    ("usd", Unit::Dollar),
    ("bucks", Unit::Dollar),
    ("mm", Unit::Length(1.0)),
    ("millimetre", Unit::Length(1.0)),
    ("millimetres", Unit::Length(1.0)),
    ("millimeter", Unit::Length(1.0)),
    ("millimeters", Unit::Length(1.0)),
    ("cm", Unit::Length(10.0)),
    ("centimetre", Unit::Length(10.0)),
    ("centimetres", Unit::Length(10.0)),
    ("centimeter", Unit::Length(10.0)),
    ("centimeters", Unit::Length(10.0)),
    ("m", Unit::Length(1000.0)),
    ("metre", Unit::Length(1000.0)),
    ("metres", Unit::Length(1000.0)),
    ("meter", Unit::Length(1000.0)),
    ("meters", Unit::Length(1000.0)),
    ("inch", INCH),
    ("inches", INCH),
    ("ft", FOOT),
    ("foot", FOOT),
    ("feet", FOOT),
    ("buck", Unit::Dollar),
];

/// The longer words come first: "new arrivals", then "new".
const SORTS: [(&str, Sort); 23] = [
    ("best rated", Sort::Rating),
    ("top rated", Sort::Rating),
    ("highest rated", Sort::Rating),
    ("best seller", Sort::Popular),
    ("best sellers", Sort::Popular),
    ("best selling", Sort::Popular),
    ("most popular", Sort::Popular),
    ("popular", Sort::Popular),
    ("bestseller", Sort::Popular),
    ("bestsellers", Sort::Popular),
    ("bestselling", Sort::Popular),
    ("most expensive", Sort::PriceDown),
    ("cheap", Sort::PriceUp),
    ("cheapest", Sort::PriceUp),
    ("smallest", Sort::SmallFirst),
    ("biggest", Sort::LargeFirst),
    ("largest", Sort::LargeFirst),
    ("new arrival", Sort::Newest),
    ("new arrivals", Sort::Newest),
    ("new in", Sort::Newest),
    ("new", Sort::Newest),
    ("newest", Sort::Newest),
    ("latest", Sort::Newest),
];

/// "About $50" is a fifth less to a fifth more.
const NEAR: f64 = 0.2;
/// After one of these a number is no price: "under 60 pieces".
const COUNTED: [&str; 37] = [
    "piece", "pieces", "pc", "pcs", "pack", "packs", "x", "kg", "kilo", "kilos", "g", "gram",
    "grams", "lb", "lbs", "pound", "pounds", "oz", "l", "litre", "litres", "liter", "liters", "ml",
    "w", "watt", "watts", "person", "people", "seater", "seats", "steps", "drawers", "shelves",
    "years", "months", "hours",
];

#[derive(Debug, Clone, Copy)]
struct Amount {
    value: f64,
    unit: Option<Unit>,
}

struct Reader<'a> {
    tokens: &'a [Token],
}

impl Reader<'_> {
    fn word(&self, i: usize) -> &str {
        match self.tokens.get(i).map(|t| &t.kind) {
            Some(Kind::Word(w)) => w,
            _ => "",
        }
    }

    /// The token after some words, when they stand at token `i`.
    fn after(&self, mut i: usize, text: &str) -> Option<usize> {
        for word in text.split(' ') {
            if self.word(i) != word {
                return None;
            }
            i += 1;
        }
        Some(i)
    }

    /// The first entry that stands at token `i`, and the token after it.
    fn listed<T: Copy>(&self, i: usize, list: &[(&str, T)]) -> Option<(T, usize)> {
        let mut found = list.iter();
        found.find_map(|&(text, value)| Some((value, self.after(i, text)?)))
    }

    fn sign(&self, i: usize, sign: char) -> bool {
        self.tokens
            .get(i)
            .is_some_and(|t| t.kind == Kind::Sign(sign))
    }

    /// No space between this token and the one before.
    fn glued(&self, i: usize) -> bool {
        i > 0
            && self
                .tokens
                .get(i)
                .is_some_and(|t| t.start == self.tokens[i - 1].end)
    }

    /// The side that a word such as "wide" names.
    fn side(&self, i: usize) -> Option<ReadingKind> {
        match self.word(i) {
            "wide" | "width" => Some(ReadingKind::Width),
            "deep" | "depth" => Some(ReadingKind::Depth),
            "high" | "tall" | "height" => Some(ReadingKind::Height),
            "long" | "length" => Some(ReadingKind::Length),
            _ => None,
        }
    }

    /// Past a hyphen inside a word: "24-inch-wide".
    fn dash(&self, i: usize) -> usize {
        i + usize::from(self.sign(i, '-') && self.glued(i) && self.glued(i + 1))
    }

    /// Past "of": "width of 80 cm", "budget of $50".
    fn of(&self, i: usize) -> usize {
        i + usize::from(self.word(i) == "of")
    }

    /// "under", "no more than", "at least", "wider than": what the number is, the
    /// side it names and the next token.
    fn comparison(&self, i: usize) -> Option<(Side, Option<ReadingKind>, usize)> {
        if ["no", "not"].contains(&self.word(i)) {
            let (side, kind, end) = self.comparison(i + 1)?;
            let other = match side {
                Side::Most => Side::Least,
                Side::Least => Side::Most,
                Side::Near => return None,
            };
            return Some((other, kind, end));
        }
        match self.listed(i, &BEFORE) {
            Some(((side, kind), end)) => Some((side, kind, end)),
            None if self.sign(i, '<') => Some((Side::Most, None, i + 1)),
            None if self.sign(i, '>') => Some((Side::Least, None, i + 1)),
            None => None,
        }
    }

    /// The same behind a number: "$50 or less", "$100+", "80 cm max".
    fn comparison_after(&self, i: usize) -> Option<(Side, usize)> {
        let plus = self.sign(i, '+') && self.glued(i);
        let (side, end) = match self.listed(i, &AFTER) {
            None if plus => (Side::Least, i + 1),
            found => found?,
        };
        // In "$50 max 60 cm high" the word belongs to the next number.
        let next = self.of(end + usize::from(self.side(end).is_some()));
        self.amount(next).is_none().then_some((side, end))
    }

    /// The unit after a number and the next token.
    fn unit(&self, i: usize) -> (Option<Unit>, usize) {
        let at = self.dash(i);
        if let Some((unit, end)) = self.listed(at, &UNITS) {
            return (Some(unit), end);
        }
        let unit = match self.word(at) {
            // "Set of 3 in blue", "12-in-1": alone, "in" is not a unit.
            "in" if self.side(self.dash(at + 1)).is_some()
                || at + 1 == self.tokens.len()
                || self.glued(at) && !self.glued(at + 1) =>
            {
                INCH
            }
            _ if self.sign(i, '$') && self.glued(i) => Unit::Dollar,
            _ if self.sign(i, '"') && self.glued(i) && !self.quoted(i) => INCH,
            _ if self.sign(i, '\'') && self.glued(i) => FOOT,
            _ => return (None, i),
        };
        (Some(unit), at + 1)
    }

    /// Does the sign at `i` close a quote that was opened before?
    fn quoted(&self, i: usize) -> bool {
        (0..i).filter(|&k| self.sign(k, '"')).count() % 2 == 1
    }

    fn number(&self, i: usize) -> Option<f64> {
        match self.tokens.get(i)?.kind {
            Kind::Number(value) => Some(value),
            _ => None,
        }
    }

    fn amount(&self, i: usize) -> Option<(Amount, usize)> {
        let dollar = self.sign(i, '$') || self.word(i) == "usd";
        let at = i + usize::from(dollar);
        let mut value = self.number(at)?;
        let (mut unit, mut end) = self.unit(at + 1);
        if dollar {
            // "$50 dollars" says it twice.
            end = if unit == Some(Unit::Dollar) {
                end
            } else {
                at + 1
            };
            unit = Some(Unit::Dollar);
        }
        // "5 ft 6 in" and 5'6" are one length.
        if let Some(inches) = self.number(end).filter(|_| unit == Some(FOOT)) {
            let (small, after) = match self.word(end + 1) {
                "in" => (Some(INCH), end + 2),
                _ => self.unit(end + 1),
            };
            if small == Some(INCH) || (small.is_none() && self.glued(end)) {
                value += inches / 12.0;
                end = after;
            }
        }
        Some((Amount { value, unit }, end))
    }

    /// The longer side of "160 x 230 cm", or one amount.
    fn sides(&self, i: usize) -> Option<(Amount, usize)> {
        let (mut most, mut end) = self.amount(i)?;
        while ["x", "by"].contains(&self.word(end))
            && let Some((next, after)) = self.amount(end + 1)
            && let Some(Unit::Length(mm)) = next.unit.or(most.unit)
        {
            let before = match most.unit {
                Some(Unit::Length(mm)) => most.value * mm,
                _ => most.value * mm,
            };
            most = Amount {
                value: before.max(next.value * mm),
                unit: Some(Unit::Length(1.0)),
            };
            end = after;
        }
        Some((most, end))
    }

    /// "$20 to $50", "20-50 cm", and with `and` also "20 and 50".
    fn pair(&self, i: usize, and: bool) -> Option<(Amount, Amount, usize)> {
        let (a, next) = self.amount(i)?;
        let joined =
            self.sign(next, '-') || self.word(next) == "to" || (and && self.word(next) == "and");
        let (b, end) = self.amount(next + 1).filter(|_| joined)?;
        Some((a, b, end))
    }

    /// The ends of a range when a number is the most, the least or about right.
    fn ends(side: Side, a: Amount) -> (Option<Amount>, Option<Amount>) {
        let part = |share: f64| Amount {
            value: a.value * share,
            ..a
        };
        match side {
            Side::Most => (None, Some(a)),
            Side::Least => (Some(a), None),
            Side::Near => (Some(part(1.0 - NEAR)), Some(part(1.0 + NEAR))),
        }
    }

    /// A price or a length that starts at token `i`.
    fn measure(&self, i: usize) -> Option<Phrase> {
        let mut named = self.side(i);
        let at = match named {
            Some(_) => self.of(i + 1),
            None => i,
        };
        // A plain "60" is money after "under", but not alone.
        let mut compared = true;
        let mut alone = false;
        let ((from, to), mut end) = if self.word(at) == "between" {
            let (a, b, end) = self.pair(at + 1, true)?;
            ((Some(a), Some(b)), end)
        } else if let Some((side, kind, next)) = self.comparison(at) {
            let mut next = self.of(next);
            if named.is_none() && self.side(next).is_some() {
                named = self.side(next);
                next = self.of(next + 1);
            }
            named = named.or(kind);
            let from = self.word(at) == "from";
            if let Some((a, b, end)) = self.pair(next, false).filter(|_| from) {
                ((Some(a), Some(b)), end)
            } else {
                let (a, end) = self.amount(next)?;
                compared = !from;
                (Self::ends(side, a), end)
            }
        } else if let Some((a, b, end)) = self.pair(at, false) {
            compared = false;
            ((Some(a), Some(b)), end)
        } else {
            // "60 dollars" and "40 inch wide" mean: no more than that.
            let (a, end) = self.sides(at)?;
            (compared, alone) = (false, true);
            (Self::ends(Side::Most, a), end)
        };
        let stated = from.and_then(|a| a.unit).or(to.and_then(|a| a.unit));
        let counted = COUNTED.contains(&self.word(self.dash(end))) || self.side(end).is_some();
        let bare = compared && named.is_none() && !counted;
        let unit = stated.or(bare.then_some(Unit::Dollar))?;
        let (mut from, mut to) = (from, to);
        // "80 cm wide or less" and "80 cm or less wide".
        for _ in 0..2 {
            if let Some((side, after)) = self.comparison_after(end).filter(|_| alone) {
                (from, to) = Self::ends(side, to?);
                (alone, end) = (false, after);
            }
            let back = self.dash(end);
            if unit != Unit::Dollar && named.is_none() && self.side(back).is_some() {
                named = self.side(back);
                end = back + 1;
            }
        }
        let whole = |a: Amount| {
            let factor = match a.unit.unwrap_or(unit) {
                Unit::Dollar => 100.0,
                Unit::Length(mm) => mm,
            };
            // `as` stops at the largest number.
            (a.value * factor).round() as u32
        };
        let (mut from, mut to) = (from.map(whole), to.map(whole));
        if let (Some(a), Some(b)) = (from, to)
            && a > b
        {
            (from, to) = (Some(b), Some(a));
        }
        Some(Phrase {
            kind: match unit {
                Unit::Dollar => ReadingKind::Price,
                Unit::Length(_) => named.unwrap_or(ReadingKind::Length),
            },
            from,
            to,
            value: None,
            sort: None,
            tokens: (i, end),
        })
    }

    fn sale(&self, i: usize) -> Option<usize> {
        let at = i + usize::from(self.word(i) == "on");
        let sale = ["sale", "offer", "offers", "discount", "discounts"];
        sale.contains(&self.word(at)).then_some(at + 1)
    }

    /// "for women", "for my dog".
    fn whom(&self, i: usize, value: &dyn Fn(&str) -> Option<String>) -> Option<(String, usize)> {
        if self.word(i) != "for" {
            return None;
        }
        let mut at = i + 1;
        while is_filler(self.word(at)) {
            at += 1;
        }
        Some((value(self.word(at))?, at + 1))
    }
}

/// Find all limits, from left to right. `whom` gives the attribute value for a
/// word after "for".
pub fn read(tokens: &[Token], whom: &dyn Fn(&str) -> Option<String>) -> Vec<Phrase> {
    let reader = Reader { tokens };
    let mut out = Vec::new();
    let mut i = 0;
    while i < tokens.len() {
        let simple = |kind, value, sort, end| Phrase {
            kind,
            from: None,
            to: None,
            value,
            sort,
            tokens: (i, end),
        };
        let found = reader
            .measure(i)
            .or_else(|| {
                let (value, end) = reader.whom(i, whom)?;
                Some(simple(ReadingKind::For, Some(value), None, end))
            })
            .or_else(|| Some(simple(ReadingKind::Sale, None, None, reader.sale(i)?)))
            .or_else(|| {
                let (sort, end) = reader.listed(i, &SORTS)?;
                let name = serde_json::to_value(sort).ok()?;
                let name = name.as_str().map(str::to_string);
                Some(simple(ReadingKind::Sort, name, Some(sort), end))
            });
        i = match found {
            Some(phrase) => {
                let end = phrase.tokens.1;
                out.push(phrase);
                end
            }
            None => i + 1,
        };
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::text::tokens;
    use ReadingKind::*;

    /// The limits in a text, short: kind, from, to, phrase.
    fn limits(text: &str) -> Vec<(ReadingKind, Option<u32>, Option<u32>, &str)> {
        let tokens = tokens(text);
        let whom = |w: &str| ["women", "dogs"].contains(&w).then(|| w.to_string());
        read(&tokens, &whom)
            .into_iter()
            .map(|p| {
                let phrase = &text[tokens[p.tokens.0].start..tokens[p.tokens.1 - 1].end];
                (p.kind, p.from, p.to, phrase)
            })
            .collect()
    }

    #[test]
    fn reads_prices() {
        for (text, from, to, phrase) in [
            ("lamp under $60", None, Some(6000), "under $60"),
            (
                "lamp below 59.99 dollars",
                None,
                Some(5999),
                "below 59.99 dollars",
            ),
            (
                "less than $1,200 sofa",
                None,
                Some(120_000),
                "less than $1,200",
            ),
            ("up to $60", None, Some(6000), "up to $60"),
            ("max $60", None, Some(6000), "max $60"),
            ("cheaper than 60$ rug", None, Some(6000), "cheaper than 60$"),
            ("rug 60 dollars", None, Some(6000), "60 dollars"),
            ("rug under 60", None, Some(6000), "under 60"),
            ("over $20", Some(2000), None, "over $20"),
            ("more than $20", Some(2000), None, "more than $20"),
            ("at least $20", Some(2000), None, "at least $20"),
            ("from $20", Some(2000), None, "from $20"),
            ("no more than $50", None, Some(5000), "no more than $50"),
            ("not over $50", None, Some(5000), "not over $50"),
            ("not less than $50", Some(5000), None, "not less than $50"),
            ("at most 50 usd", None, Some(5000), "at most 50 usd"),
            ("maximum 50 bucks", None, Some(5000), "maximum 50 bucks"),
            ("min. $50 lamp", Some(5000), None, "min. $50"),
            ("lamp <50", None, Some(5000), "<50"),
            ("lamp <= $50", None, Some(5000), "<= $50"),
            ("lamp >50", Some(5000), None, ">50"),
            ("$50 or less", None, Some(5000), "$50 or less"),
            ("lamp $50 and up", Some(5000), None, "$50 and up"),
            ("$50+ lamp", Some(5000), None, "$50+"),
            ("starting at $50", Some(5000), None, "starting at $50"),
            ("around $50", Some(4000), Some(6000), "around $50"),
            ("budget of $50", None, Some(5000), "budget of $50"),
            // A plain number is money in any place of the text.
            ("under 50 lamp", None, Some(5000), "under 50"),
            ("under 50 for my bedroom", None, Some(5000), "under 50"),
            ("sofa under 500 in blue", None, Some(50_000), "under 500"),
            (
                "between $20 and $50 mug",
                Some(2000),
                Some(5000),
                "between $20 and $50",
            ),
            ("$20-$50 mug", Some(2000), Some(5000), "$20-$50"),
            ("$20 to $50", Some(2000), Some(5000), "$20 to $50"),
            ("from $50 to $20", Some(2000), Some(5000), "from $50 to $20"),
            (
                "20 to 50 dollars",
                Some(2000),
                Some(5000),
                "20 to 50 dollars",
            ),
        ] {
            assert_eq!(limits(text), [(Price, from, to, phrase)], "{text}");
        }
    }

    #[test]
    fn reads_lengths() {
        for (text, kind, from, to, phrase) in [
            (
                "desk under 120 cm wide",
                Width,
                None,
                Some(1200),
                "under 120 cm wide",
            ),
            ("max 1 m high", Height, None, Some(1000), "max 1 m high"),
            ("40 inch wide desk", Width, None, Some(1016), "40 inch wide"),
            ("under 30\" lamp", Length, None, Some(762), "under 30\""),
            ("5 ft tall", Height, None, Some(1524), "5 ft tall"),
            ("5' long", Length, None, Some(1524), "5' long"),
            ("over 300mm deep", Depth, Some(300), None, "over 300mm deep"),
            (
                "shelf 50-80cm wide",
                Width,
                Some(500),
                Some(800),
                "50-80cm wide",
            ),
            (
                "width under 1.2 m",
                Width,
                None,
                Some(1200),
                "width under 1.2 m",
            ),
            ("mirror 30 in", Length, None, Some(762), "30 in"),
            ("24-inch table", Length, None, Some(610), "24-inch"),
            ("24-inch-wide", Width, None, Some(610), "24-inch-wide"),
            ("5 ft 6 in rug", Length, None, Some(1676), "5 ft 6 in"),
            ("rug 5 ft 6 in", Length, None, Some(1676), "5 ft 6 in"),
            ("rug 5'6\"", Length, None, Some(1676), "5'6\""),
            ("160 x 230 cm", Length, None, Some(2300), "160 x 230 cm"),
            ("2m x 3m rug", Length, None, Some(3000), "2m x 3m"),
            (
                "no more than 40 cm high",
                Height,
                None,
                Some(400),
                "no more than 40 cm high",
            ),
            (
                "not wider than 80 cm",
                Width,
                None,
                Some(800),
                "not wider than 80 cm",
            ),
            (
                "taller than 1 m",
                Height,
                Some(1000),
                None,
                "taller than 1 m",
            ),
            ("max width 80 cm", Width, None, Some(800), "max width 80 cm"),
            (
                "height of 90 centimetres",
                Height,
                None,
                Some(900),
                "height of 90 centimetres",
            ),
            (
                "80 cm wide or less",
                Width,
                None,
                Some(800),
                "80 cm wide or less",
            ),
            (
                "1 m or more high",
                Height,
                Some(1000),
                None,
                "1 m or more high",
            ),
            (
                "about 1 m wide",
                Width,
                Some(800),
                Some(1200),
                "about 1 m wide",
            ),
        ] {
            assert_eq!(limits(text), [(kind, from, to, phrase)], "{text}");
        }
    }

    #[test]
    fn leaves_other_numbers_in_the_text() {
        for text in [
            "18 piece dinner set",
            "under 60 pieces",
            "under 60-piece set",
            "under 10 kg dumbbell",
            "wider than 80",
            "rug 5 x 7",
            "12-in-1 tool",
            "12in1",
            "set of 3 in blue",
            "between friends",
            "20-50",
            "over the door hook",
            "size 42 boots",
            "\"size 40\"",
            "from",
            "$",
        ] {
            assert_eq!(limits(text), [], "{text}");
        }
    }

    #[test]
    fn reads_whom_sale_and_sort() {
        let found = limits("cheap boots for women on sale, best rated gift for my dogs");
        let kinds: Vec<_> = found.iter().map(|l| (l.0, l.3)).collect();
        assert_eq!(
            kinds,
            [
                (Sort, "cheap"),
                (For, "for women"),
                (Sale, "on sale"),
                (Sort, "best rated"),
                (For, "for my dogs"),
            ]
        );
        assert_eq!(limits("best lamp for reading"), []);
        // The word between two numbers belongs to the second one.
        let two = limits("$50 min 60 cm high");
        assert_eq!(two[0], (Price, None, Some(5000), "$50"));
        assert_eq!(two[1], (Height, Some(600), None, "min 60 cm high"));
        for (text, sort) in [
            ("top rated lamp", "top rated"),
            ("most expensive sofa", "most expensive"),
            ("best sellers", "best sellers"),
            ("new lamps", "new"),
        ] {
            assert_eq!(limits(text), [(Sort, None, None, sort)], "{text}");
        }
    }
}
