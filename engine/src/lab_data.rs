//! Synthetic data for the Lab.
//!
//! Everything here is made up by a seeded generator, so a run is repeatable
//! and no real book or person is involved. Titles are strings of invented
//! syllables ("Kobasi Temuro"); they only exist to give the structures
//! something to chew on.

/// The sizes the Lab accepts.
pub const SIZES: [u32; 3] = [1_000, 10_000, 100_000];

/// Reject any size that is not one of [`SIZES`].
pub fn check_size(n: u32) -> Result<(), String> {
    if SIZES.contains(&n) {
        Ok(())
    } else {
        Err(format!("size must be 1000, 10000 or 100000, not {n}"))
    }
}

/// A small, fast, seeded random number generator (xorshift64*).
/// Not for security; only to make test data repeatable.
#[derive(Debug, Clone)]
pub struct Rng(u64);

impl Rng {
    /// A generator for `seed`. Seed 0 is replaced, since xorshift cannot start at 0.
    pub fn new(seed: u64) -> Self {
        Self(if seed == 0 {
            0x9E37_79B9_7F4A_7C15
        } else {
            seed
        })
    }

    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    /// A number in `0..bound`. `bound` must be at least 1.
    pub fn below(&mut self, bound: u32) -> u32 {
        debug_assert!(bound >= 1);
        // The high bits of xorshift64* are the best ones.
        (((self.next_u64() >> 32) * u64::from(bound)) >> 32) as u32
    }

    /// True about `percent` times in 100.
    pub fn chance(&mut self, percent: u32) -> bool {
        self.below(100) < percent
    }
}

const CONSONANTS: [char; 12] = ['b', 'd', 'f', 'g', 'k', 'l', 'm', 'n', 'r', 's', 't', 'v'];
const VOWELS: [char; 5] = ['a', 'e', 'i', 'o', 'u'];

/// One invented lower-case word of three or four two-letter syllables.
pub fn word(rng: &mut Rng) -> String {
    let syllables = 3 + usize::from(rng.chance(30));
    let mut out = String::with_capacity(syllables * 2);
    for _ in 0..syllables {
        out.push(CONSONANTS[rng.below(CONSONANTS.len() as u32) as usize]);
        out.push(VOWELS[rng.below(VOWELS.len() as u32) as usize]);
    }
    out
}

/// A synthetic title of two or three words, each starting with a capital.
pub fn title(rng: &mut Rng) -> String {
    let words = 2 + usize::from(rng.chance(50));
    let mut out = String::new();
    for i in 0..words {
        if i > 0 {
            out.push(' ');
        }
        let w = word(rng);
        let mut chars = w.chars();
        if let Some(first) = chars.next() {
            out.extend(first.to_uppercase());
            out.push_str(chars.as_str());
        }
    }
    out
}

/// `n` synthetic titles.
pub fn titles(rng: &mut Rng, n: u32) -> Vec<String> {
    (0..n).map(|_| title(rng)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_seed_same_data() {
        let a = titles(&mut Rng::new(7), 50);
        let b = titles(&mut Rng::new(7), 50);
        let c = titles(&mut Rng::new(8), 50);
        assert_eq!(a, b);
        assert_ne!(a, c);
    }

    #[test]
    fn below_stays_in_range_and_zero_seed_works() {
        let mut r = Rng::new(0);
        for bound in [1, 2, 7, 1000, u32::MAX] {
            for _ in 0..200 {
                assert!(r.below(bound) < bound);
            }
        }
    }

    #[test]
    fn titles_are_plain_words() {
        for t in titles(&mut Rng::new(1), 100) {
            let parts: Vec<&str> = t.split(' ').collect();
            assert!((2..=3).contains(&parts.len()), "{t}");
            assert!(
                parts
                    .iter()
                    .all(|p| p.len() >= 6 && p.chars().all(|c| c.is_ascii_alphabetic()))
            );
        }
    }

    #[test]
    fn only_the_three_sizes_are_accepted() {
        for n in SIZES {
            assert!(check_size(n).is_ok());
        }
        for n in [0, 1, 999, 1001, 50_000, u32::MAX] {
            assert!(check_size(n).is_err());
        }
    }
}
