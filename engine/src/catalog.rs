//! The book catalog: real public-domain works plus made-up shop fields.
//!
//! `catalog/books.json` holds the real metadata. Price, format and page count
//! are demo data, derived from the book id with a fixed hash so that every
//! build and every test sees the same numbers.

use serde::{Deserialize, Serialize};

/// The real metadata of one work, as stored in `catalog/books.json`.
#[derive(Debug, Clone, Deserialize)]
struct RawBook {
    id: String,
    title: String,
    author: String,
    translator: Option<String>,
    culture: String,
    kind: String,
    era: String,
    edition_year: u16,
    blurb: String,
    tags: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Paperback,
    Hardback,
    Cloth,
}

/// A book in the shop. `index` is its position in the catalog and is the id
/// every structure stores (a `u32` is smaller than a string).
#[derive(Debug, Clone, Serialize)]
pub struct Book {
    pub index: u32,
    pub id: String,
    pub title: String,
    pub author: String,
    pub translator: Option<String>,
    pub culture: String,
    pub kind: String,
    pub era: String,
    pub edition_year: u16,
    pub blurb: String,
    pub tags: Vec<String>,
    /// Demo price in cents.
    pub price_cents: u32,
    pub format: Format,
    pub pages: u16,
}

#[derive(Debug, Clone, Default)]
pub struct Catalog {
    books: Vec<Book>,
}

/// FNV-1a, 64 bit. Small, fixed and the same on every platform.
pub fn fnv1a(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        hash ^= u64::from(b);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

impl Catalog {
    /// Parse the catalog JSON. Fails on malformed JSON or duplicate ids.
    pub fn from_json(json: &str) -> Result<Self, String> {
        let raw: Vec<RawBook> = serde_json::from_str(json).map_err(|e| e.to_string())?;
        let mut seen = std::collections::HashSet::new();
        let mut books = Vec::with_capacity(raw.len());
        for (i, r) in raw.into_iter().enumerate() {
            if !seen.insert(r.id.clone()) {
                return Err(format!("duplicate book id {}", r.id));
            }
            let h = fnv1a(r.id.as_bytes());
            let format = match h % 5 {
                0 | 1 => Format::Paperback,
                2 | 3 => Format::Hardback,
                _ => Format::Cloth,
            };
            let base = match format {
                Format::Paperback => 699,
                Format::Hardback => 1999,
                Format::Cloth => 3499,
            };
            // Whole units ending in .99, spread over about 25 units per format.
            let price_cents = base + ((h >> 8) % 26) as u32 * 100;
            let pages = 180 + ((h >> 20) % 900) as u16;
            books.push(Book {
                index: i as u32,
                id: r.id,
                title: r.title,
                author: r.author,
                translator: r.translator,
                culture: r.culture,
                kind: r.kind,
                era: r.era,
                edition_year: r.edition_year,
                blurb: r.blurb,
                tags: r.tags,
                price_cents,
                format,
                pages,
            });
        }
        Ok(Self { books })
    }

    pub fn len(&self) -> usize {
        self.books.len()
    }

    pub fn is_empty(&self) -> bool {
        self.books.is_empty()
    }

    pub fn get(&self, index: u32) -> Option<&Book> {
        self.books.get(index as usize)
    }

    pub fn books(&self) -> &[Book] {
        &self.books
    }

    /// A short hash of the book ids in catalog order. Saved events name books
    /// by index, so a saved log is only valid for the catalog it was written
    /// with: the page stores this next to the log and starts fresh when it
    /// changes. Prices and every other shop field come from the id, so the
    /// ids in order are enough.
    pub fn fingerprint(&self) -> String {
        let ids: Vec<&str> = self.books.iter().map(|b| b.id.as_str()).collect();
        format!("{:016x}", fnv1a(ids.join("\n").as_bytes()))
    }

    /// Number of distinct cultures, for the shop header.
    pub fn culture_count(&self) -> usize {
        let mut c: Vec<&str> = self.books.iter().map(|b| b.culture.as_str()).collect();
        c.sort_unstable();
        c.dedup();
        c.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TWO: &str = r#"[
      {"id":"a","title":"A","author":"X","translator":null,"culture":"Greek","kind":"epic","era":"old","edition_year":1900,"blurb":"b","tags":["t"]},
      {"id":"b","title":"B","author":"Y","translator":"Z","culture":"Norse","kind":"saga","era":"old","edition_year":1901,"blurb":"b","tags":["t"]}
    ]"#;

    #[test]
    fn parses_and_indexes_books() {
        let c = Catalog::from_json(TWO).unwrap();
        assert_eq!(c.len(), 2);
        assert_eq!(c.get(1).unwrap().id, "b");
        assert_eq!(c.culture_count(), 2);
    }

    #[test]
    fn demo_fields_are_stable_and_in_range() {
        let a = Catalog::from_json(TWO).unwrap();
        let b = Catalog::from_json(TWO).unwrap();
        for (x, y) in a.books().iter().zip(b.books()) {
            assert_eq!(x.price_cents, y.price_cents);
            assert!(x.price_cents % 100 == 99);
            assert!((699..=6000).contains(&x.price_cents));
        }
    }

    #[test]
    fn rejects_duplicate_ids() {
        let dup = TWO.replace("\"id\":\"b\"", "\"id\":\"a\"");
        assert!(Catalog::from_json(&dup).unwrap_err().contains("duplicate"));
    }

    #[test]
    fn fingerprint_changes_when_a_book_is_added_removed_or_moved() {
        const THREE: &str = r#"[
          {"id":"a","title":"A","author":"X","translator":null,"culture":"Greek","kind":"epic","era":"old","edition_year":1900,"blurb":"b","tags":["t"]},
          {"id":"b","title":"B","author":"Y","translator":"Z","culture":"Norse","kind":"saga","era":"old","edition_year":1901,"blurb":"b","tags":["t"]},
          {"id":"c","title":"C","author":"Y","translator":null,"culture":"Norse","kind":"saga","era":"old","edition_year":1902,"blurb":"b","tags":["t"]}
        ]"#;
        let print = |json: &str| Catalog::from_json(json).unwrap().fingerprint();
        let two = print(TWO);
        assert_eq!(two.len(), 16);
        assert_eq!(two, print(TWO), "the same catalog gives the same print");
        // A new title or year for the same ids keeps every saved event valid.
        assert_eq!(
            two,
            print(&TWO.replace("\"title\":\"A\"", "\"title\":\"A2\""))
        );
        assert_ne!(two, print(THREE), "added");
        let swapped = TWO
            .replace("\"id\":\"a\"", "\"id\":\"tmp\"")
            .replace("\"id\":\"b\"", "\"id\":\"a\"")
            .replace("\"id\":\"tmp\"", "\"id\":\"b\"");
        assert_ne!(two, print(&swapped), "moved");
        let one = r#"[{"id":"a","title":"A","author":"X","translator":null,"culture":"Greek","kind":"epic","era":"old","edition_year":1900,"blurb":"b","tags":["t"]}]"#;
        assert_ne!(two, print(one), "removed");
    }

    #[test]
    fn real_catalog_loads() {
        let c = Catalog::from_json(include_str!("../../catalog/books.json")).unwrap();
        assert!(c.len() >= 100, "catalog has {} books", c.len());
        assert!(c.culture_count() >= 15);
    }
}
