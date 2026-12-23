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

/// "At most" or "at least".
#[derive(Debug, Clone, Copy, PartialEq)]
enum Side {
    Most,
    Least,
}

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

    /// "under", "less than", "at least": the side and the next token.
    fn comparison(&self, i: usize) -> Option<(Side, usize)> {
        let two = self.word(i + 1);
        match (self.word(i), two) {
            ("less" | "cheaper", "than") | ("up", "to") => Some((Side::Most, i + 2)),
            ("more", "than") | ("at", "least") => Some((Side::Least, i + 2)),
            ("under" | "below" | "max", _) => Some((Side::Most, i + 1)),
            ("over" | "above" | "from", _) => Some((Side::Least, i + 1)),
            _ => None,
        }
    }

    /// The unit after a number and the next token.
    fn unit(&self, i: usize, compared: bool) -> (Option<Unit>, usize) {
        let unit = match self.word(i) {
            "dollar" | "dollars" => Unit::Dollar,
            "mm" => Unit::Length(1.0),
            "cm" => Unit::Length(10.0),
            "m" | "metre" | "metres" | "meter" | "meters" => Unit::Length(1000.0),
            "inch" | "inches" => Unit::Length(25.4),
            "ft" | "foot" | "feet" => Unit::Length(304.8),
            // "Set of 3 in blue": alone, "in" is not a unit.
            "in" if compared
                || self.glued(i)
                || self.side(i + 1).is_some()
                || i + 1 == self.tokens.len() =>
            {
                Unit::Length(25.4)
            }
            _ if self.sign(i, '$') && self.glued(i) => Unit::Dollar,
            _ if self.sign(i, '"') && self.glued(i) && !self.quoted(i) => Unit::Length(25.4),
            _ if self.sign(i, '\'') && self.glued(i) => Unit::Length(304.8),
            _ => return (None, i),
        };
        (Some(unit), i + 1)
    }

    /// Does the sign at `i` close a quote that was opened before?
    fn quoted(&self, i: usize) -> bool {
        (0..i).filter(|&k| self.sign(k, '"')).count() % 2 == 1
    }

    fn amount(&self, i: usize, compared: bool) -> Option<(Amount, usize)> {
        let dollar = self.sign(i, '$');
        let at = i + usize::from(dollar);
        let Some(Kind::Number(value)) = self.tokens.get(at).map(|t| &t.kind) else {
            return None;
        };
        let (unit, end) = if dollar {
            (Some(Unit::Dollar), at + 1)
        } else {
            self.unit(at + 1, compared)
        };
        Some((
            Amount {
                value: *value,
                unit,
            },
            end,
        ))
    }

    /// "$20 to $50", "20-50 cm", and with `joined` also "20 and 50".
    fn pair(&self, i: usize, and: bool) -> Option<(Amount, Amount, usize)> {
        let (a, next) = self.amount(i, false)?;
        let joined =
            self.sign(next, '-') || self.word(next) == "to" || (and && self.word(next) == "and");
        let (b, end) = self.amount(next + 1, false).filter(|_| joined)?;
        Some((a, b, end))
    }

    /// A price or a length that starts at token `i`.
    fn measure(&self, i: usize) -> Option<Phrase> {
        let front = self.side(i);
        let at = i + usize::from(front.is_some());
        let between = self.word(at) == "between";
        let (from, to, end, compared) = if between {
            let (a, b, end) = self.pair(at + 1, true)?;
            (Some(a), Some(b), end, true)
        } else if let Some((side, next)) = self.comparison(at) {
            if let Some((a, b, end)) = self.pair(next, false).filter(|_| self.word(at) == "from") {
                (Some(a), Some(b), end, true)
            } else {
                let (a, end) = self.amount(next, true)?;
                match side {
                    Side::Most => (None, Some(a), end, true),
                    Side::Least => (Some(a), None, end, self.word(at) != "from"),
                }
            }
        } else if let Some((a, b, end)) = self.pair(at, false) {
            (Some(a), Some(b), end, false)
        } else {
            // "60 dollars" and "40 inch wide" mean: no more than that.
            let (a, end) = self.amount(at, false)?;
            (None, Some(a), end, false)
        };
        let stated = from.and_then(|a| a.unit).or(to.and_then(|a| a.unit));
        // "Under 60" at the end of the text is money. "Under 60 pieces" is not.
        let bare = compared && front.is_none() && end == self.tokens.len();
        let unit = stated.or(bare.then_some(Unit::Dollar))?;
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
        let back = self.side(end).filter(|_| front.is_none());
        let (kind, end) = match unit {
            Unit::Dollar => (ReadingKind::Price, end),
            Unit::Length(_) => (
                front.or(back).unwrap_or(ReadingKind::Length),
                end + usize::from(back.is_some()),
            ),
        };
        Some(Phrase {
            kind,
            from,
            to,
            value: None,
            sort: None,
            tokens: (i, end),
        })
    }

    fn sorting(&self, i: usize) -> Option<(Sort, usize)> {
        let sort = match self.word(i) {
            "cheap" | "cheapest" => Sort::PriceUp,
            "smallest" => Sort::SmallFirst,
            "biggest" | "largest" => Sort::LargeFirst,
            "newest" => Sort::Newest,
            "best" if self.word(i + 1) == "rated" => return Some((Sort::Rating, i + 2)),
            _ => return None,
        };
        Some((sort, i + 1))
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
                let (sort, end) = reader.sorting(i)?;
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
        ] {
            assert_eq!(limits(text), [(kind, from, to, phrase)], "{text}");
        }
    }

    #[test]
    fn leaves_other_numbers_in_the_text() {
        for text in [
            "18 piece dinner set",
            "under 60 pieces",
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
    }
}
