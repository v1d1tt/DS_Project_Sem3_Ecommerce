//! What the tests share: the real catalogue and a small source of choices.
#![allow(dead_code)]

use engine::Engine;
use engine::catalog::Catalog;

/// The real catalogue file.
pub const CATALOG: &str = include_str!("../data/catalog.json");

pub fn store() -> Engine {
    Engine::new(CATALOG).unwrap()
}

pub fn catalog() -> Catalog {
    Catalog::from_json(CATALOG).unwrap()
}

/// Makes many choices from one number, so a failing case is one number to repeat.
pub struct Dice(pub u64);

impl Dice {
    pub fn below(&mut self, n: usize) -> usize {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        ((z ^ (z >> 31)) % n.max(1) as u64) as usize
    }

    /// True in one of `n` cases.
    pub fn one_in(&mut self, n: usize) -> bool {
        self.below(n) == 0
    }

    pub fn pick<'a, T>(&mut self, items: &'a [T]) -> &'a T {
        &items[self.below(items.len())]
    }
}
