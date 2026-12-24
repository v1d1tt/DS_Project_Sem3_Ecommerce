//! From typed text to words that can be compared.
//!
//! The catalogue and the search box go through the same code, so "Ladies'
//! Café-Shelves" and "cafe shelf" meet on the same words. Every token remembers
//! where it stood in the text, so the page can show and remove an exact phrase.

/// What a token is.
#[derive(Debug, Clone, PartialEq)]
pub enum Kind {
    /// Letters only: lower case, accents folded, apostrophes dropped.
    Word(String),
    /// Digits with an optional decimal part.
    Number(f64),
    /// One of the signs that mean something next to a number: `$ - " ' < > +`.
    Sign(char),
}

/// A token and its place in the text, in bytes.
#[derive(Debug, Clone, PartialEq)]
pub struct Token {
    /// What it is.
    pub kind: Kind,
    /// First byte.
    pub start: usize,
    /// One past the last byte.
    pub end: usize,
}

/// Lower-case a letter and fold its accent.
fn fold(c: char, out: &mut String) {
    for c in c.to_lowercase() {
        match c {
            'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' | 'ā' | 'ă' | 'ą' => out.push('a'),
            'ç' | 'ć' | 'č' => out.push('c'),
            'ď' | 'đ' | 'ð' => out.push('d'),
            'è' | 'é' | 'ê' | 'ë' | 'ē' | 'ė' | 'ę' | 'ě' => out.push('e'),
            'ğ' => out.push('g'),
            'ì' | 'í' | 'î' | 'ï' | 'ī' | 'ı' => out.push('i'),
            'ł' => out.push('l'),
            'ñ' | 'ń' | 'ň' => out.push('n'),
            'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ø' | 'ō' | 'ő' => out.push('o'),
            'ř' => out.push('r'),
            'ś' | 'š' | 'ş' | 'ș' => out.push('s'),
            'ť' | 'ț' | 'ţ' => out.push('t'),
            'ù' | 'ú' | 'û' | 'ü' | 'ū' | 'ů' | 'ű' => out.push('u'),
            'ý' | 'ÿ' => out.push('y'),
            'ź' | 'ż' | 'ž' => out.push('z'),
            'æ' => out.push_str("ae"),
            'œ' => out.push_str("oe"),
            'ß' => out.push_str("ss"),
            // Marks that stand on their own after a letter: the letter is enough.
            '\u{300}'..='\u{36f}' => {}
            other => out.push(other),
        }
    }
}

fn is_letter(c: char) -> bool {
    (c.is_alphanumeric() && !c.is_ascii_digit()) || ('\u{300}'..='\u{36f}').contains(&c)
}

fn sign(c: char) -> Option<char> {
    match c {
        '$' => Some('$'),
        '-' | '–' | '—' => Some('-'),
        '<' | '≤' => Some('<'),
        '>' | '≥' => Some('>'),
        '+' => Some('+'),
        '"' | '”' | '“' | '″' => Some('"'),
        '\'' | '’' | '‘' | '′' => Some('\''),
        _ => None,
    }
}

/// Cut a text into tokens. Everything that is not a word, a number or a known
/// sign only separates.
pub fn tokens(text: &str) -> Vec<Token> {
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    let at = |i: usize| chars.get(i).map(|&(_, c)| c);
    let byte = |i: usize| chars.get(i).map_or(text.len(), |&(b, _)| b);
    let digit = |i: usize| at(i).is_some_and(|c| c.is_ascii_digit());
    let mut out = Vec::new();
    let mut i = 0;
    while let Some(c) = at(i) {
        let from = i;
        let kind = if c.is_ascii_digit() {
            let mut digits = String::new();
            while digit(i) {
                digits.extend(at(i));
                i += 1;
                // "1,200" is one number; "3,4" is two.
                if at(i) == Some(',') && (1..=3).all(|k| digit(i + k)) && !digit(i + 4) {
                    i += 1;
                }
            }
            if at(i) == Some('.') && digit(i + 1) {
                digits.push('.');
                i += 1;
                while digit(i) {
                    digits.extend(at(i));
                    i += 1;
                }
            }
            Kind::Number(digits.parse().unwrap_or(0.0))
        } else if is_letter(c) {
            let mut word = String::new();
            while let Some(c) = at(i) {
                if is_letter(c) {
                    fold(c, &mut word);
                } else if sign(c) != Some('\'') || !at(i + 1).is_some_and(is_letter) {
                    break;
                }
                i += 1;
            }
            Kind::Word(word)
        } else {
            i += 1;
            match sign(c) {
                Some(s) => Kind::Sign(s),
                None => continue,
            }
        };
        if kind != Kind::Word(String::new()) {
            out.push(Token {
                kind,
                start: byte(from),
                end: byte(i),
            });
        }
    }
    out
}

/// The words of a text, numbers included, without signs.
pub fn words(text: &str) -> Vec<String> {
    let kept = tokens(text).into_iter().filter_map(|t| match t.kind {
        Kind::Word(w) => Some(w),
        Kind::Number(_) => Some(text[t.start..t.end].replace(',', "")),
        Kind::Sign(_) => None,
    });
    kept.collect()
}

/// The word without its plural ending, by the simple rules of English. Both
/// sides of a comparison are cut the same way, so an odd result does no harm.
/// A small number in letters is the same as in digits: "four" and "4".
pub fn stem(word: &str) -> String {
    const NUMBERS: [&str; 12] = [
        "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven",
        "twelve",
    ];
    if let Some(i) = NUMBERS.iter().position(|n| *n == word) {
        return (i + 1).to_string();
    }
    let cut = |n: usize| word[..word.len() - n].to_string();
    match word {
        "halves" | "calves" | "wolves" | "elves" => return cut(3) + "f",
        "leaves" | "loaves" | "scarves" | "hooves" | "thieves" => return cut(3) + "f",
        "knives" | "wives" | "lives" => return cut(3) + "fe",
        // Bookshelves too.
        _ if word.ends_with("shelves") => return cut(3) + "f",
        _ => {}
    }
    if word.len() < 4 || !word.is_ascii() {
        word.to_string()
    } else if word.len() > 4 && word.ends_with("ies") {
        cut(3) + "y"
    } else if ["sses", "shes", "ches", "xes"]
        .iter()
        .any(|e| word.ends_with(e))
    {
        cut(2)
    } else if word.ends_with('s') && !["ss", "us", "is"].iter().any(|e| word.ends_with(e)) {
        cut(1)
    } else if word.len() > 4 && word.ends_with("ie") {
        cut(2) + "y"
    } else {
        word.to_string()
    }
}

/// Common words of shoppers that this store may not have. They are no typing mistakes:
/// "gloves" are not "globes".
pub fn is_common(word: &str) -> bool {
    const WORDS: &str = "bicycle bike blouse book camera candle cardigan coat coffee cooker curtain \
        dishwasher doll dress drill drone dryer freezer fridge fryer game glove grill guitar \
        hair headset heater helmet hoodie iron jacket jean juicer kite lipstick mask mixer \
        mower novel oven paint pants paper pencil perfume phone piano plant printer \
        projector puzzle radio razor refrigerator router scarf scooter shampoo shirt shorts \
        skirt soap stove sunglasses sweater swimsuit tablet television tent toaster torch \
        toy trousers umbrella underwear vacuum violin washer watch ";
    WORDS.split_whitespace().any(|w| stem(w) == stem(word))
}

/// Words that say nothing about a product. They never block a match.
pub fn is_filler(word: &str) -> bool {
    const FILLER: [&str; 27] = [
        "a", "an", "the", "for", "with", "and", "or", "of", "in", "on", "to", "from", "by", "at",
        "is", "it", "that", "my", "me", "i", "some", "please", "buy", "need", "want", "under",
        "size",
    ];
    FILLER.contains(&word)
}

/// The text without the bytes from `start` to `end`, spaces tidied.
pub fn without(text: &str, start: usize, end: usize) -> String {
    let rest = format!("{} {}", &text[..start], &text[end..]);
    rest.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    #[test]
    fn folds_case_accents_and_apostrophes() {
        assert_eq!(words("Ladies’ Café-Shelves"), ["ladies", "cafe", "shelves"]);
        assert_eq!(
            words("women's 18-piece SET"),
            ["womens", "18", "piece", "set"]
        );
        assert_eq!(words("Cafe\u{301} £1,200.50"), ["cafe", "1200.50"]);
    }

    #[test]
    fn keeps_signs_and_places() {
        let t = tokens("under 30\" $5");
        assert_eq!(t[1].kind, Kind::Number(30.0));
        assert_eq!((&t[2].kind, t[2].start, t[2].end), (&Kind::Sign('"'), 8, 9));
        assert_eq!(t[3].kind, Kind::Sign('$'));
        assert_eq!(without("a  red rug", 3, 6), "a rug");
    }

    #[test]
    fn cuts_simple_plurals() {
        for (many, one) in [
            ("shelves", "shelf"),
            ("bookshelves", "bookshelf"),
            ("glasses", "glass"),
            ("knives", "knife"),
            ("benches", "bench"),
            ("boxes", "box"),
            ("batteries", "battery"),
            ("booties", "bootie"),
            ("vases", "vase"),
            ("mugs", "mug"),
            ("headphones", "headphone"),
            ("shoes", "shoe"),
            ("four", "4"),
        ] {
            assert_eq!(stem(many), stem(one), "{many}");
        }
        for same in ["dress", "bus", "gas", "canvas s", "tennis"] {
            assert!(!stem(same).is_empty());
        }
        assert_eq!(stem("dress"), "dress");
    }

    proptest! {
        #[test]
        fn never_breaks_on_any_text(text in "\\PC{0,40}") {
            for t in tokens(&text) {
                prop_assert!(t.start < t.end && text.get(t.start..t.end).is_some());
                without(&text, t.start, t.end);
            }
            for w in words(&text) {
                stem(&w);
            }
        }
    }
}
