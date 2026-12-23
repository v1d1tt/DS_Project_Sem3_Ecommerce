//! A set of products as one bit per product.
//!
//! Every filter value has such a set. A facet count is then "how many bits do
//! these two sets share", which the processor answers 64 products at a time.

/// A set of numbers below a fixed size.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bits {
    words: Vec<u64>,
    size: usize,
}

impl Bits {
    /// The empty set for numbers below `size`.
    pub fn none(size: usize) -> Self {
        Self {
            words: vec![0; size.div_ceil(64)],
            size,
        }
    }

    /// All numbers below `size`.
    pub fn all(size: usize) -> Self {
        let mut bits = Self {
            words: vec![u64::MAX; size.div_ceil(64)],
            size,
        };
        if let Some(last) = bits.words.last_mut()
            && !size.is_multiple_of(64)
        {
            *last = (1 << (size % 64)) - 1;
        }
        bits
    }

    /// Put `i` in or take it out. A number that is too large is ignored.
    pub fn set(&mut self, i: u32, on: bool) {
        if (i as usize) < self.size {
            let (word, bit) = (i as usize / 64, 1u64 << (i % 64));
            if on {
                self.words[word] |= bit;
            } else {
                self.words[word] &= !bit;
            }
        }
    }

    /// Is `i` in the set?
    pub fn has(&self, i: u32) -> bool {
        self.words
            .get(i as usize / 64)
            .is_some_and(|w| w >> (i % 64) & 1 == 1)
    }

    /// Keep only what is also in `other`.
    pub fn and(&mut self, other: &Bits) {
        for (a, b) in self.words.iter_mut().zip(&other.words) {
            *a &= b;
        }
    }

    /// Add everything in `other`.
    pub fn or(&mut self, other: &Bits) {
        for (a, b) in self.words.iter_mut().zip(&other.words) {
            *a |= b;
        }
    }

    /// How many numbers are in the set.
    pub fn count(&self) -> u32 {
        self.words.iter().map(|w| w.count_ones()).sum()
    }

    /// How many numbers are in both sets.
    pub fn shared(&self, other: &Bits) -> u32 {
        let pairs = self.words.iter().zip(&other.words);
        pairs.map(|(a, b)| (a & b).count_ones()).sum()
    }

    /// True when the sets have at least one number in common.
    pub fn meets(&self, other: &Bits) -> bool {
        self.words.iter().zip(&other.words).any(|(a, b)| a & b != 0)
    }

    /// The numbers in the set, smallest first.
    pub fn iter(&self) -> impl Iterator<Item = u32> + '_ {
        self.words.iter().enumerate().flat_map(|(i, &word)| {
            let mut left = word;
            std::iter::from_fn(move || {
                let bit = (left != 0).then(|| left.trailing_zeros())?;
                left &= left - 1;
                Some(i as u32 * 64 + bit)
            })
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;
    use std::collections::BTreeSet;

    proptest! {
        #[test]
        fn matches_btreeset(
            size in 0usize..200,
            a in prop::collection::vec((0u32..220, any::<bool>()), 0..120),
            b in prop::collection::vec(0u32..220, 0..120),
        ) {
            let (mut mine, mut model) = (Bits::none(size), BTreeSet::new());
            for (i, on) in a {
                mine.set(i, on);
                if on && (i as usize) < size { model.insert(i); } else { model.remove(&i); }
            }
            let (mut other, mut other_model) = (Bits::none(size), BTreeSet::new());
            for i in b {
                other.set(i, true);
                if (i as usize) < size { other_model.insert(i); }
            }
            prop_assert_eq!(mine.iter().collect::<Vec<_>>(), model.iter().copied().collect::<Vec<_>>());
            prop_assert_eq!(mine.count() as usize, model.len());
            prop_assert!((0..230).all(|i| mine.has(i) == model.contains(&i)));
            let shared: BTreeSet<u32> = model.intersection(&other_model).copied().collect();
            prop_assert_eq!(mine.shared(&other) as usize, shared.len());
            prop_assert_eq!(mine.meets(&other), !shared.is_empty());
            let (mut both, mut either) = (mine.clone(), mine.clone());
            both.and(&other);
            either.or(&other);
            prop_assert_eq!(both.iter().collect::<BTreeSet<_>>(), shared);
            prop_assert_eq!(either.iter().collect::<BTreeSet<_>>(), model.union(&other_model).copied().collect());
            prop_assert_eq!(Bits::all(size).iter().collect::<Vec<_>>(), (0..size as u32).collect::<Vec<_>>());
        }
    }
}
