//! One sort for the whole engine.
//!
//! The sort of the standard library is compiled again for every type and every
//! rule, which made a tenth of the wasm file. This one sorts places in a list, so
//! the machine code is there one time.

use std::cmp::Ordering;

/// Sort a list. Equal things keep their order.
pub fn sort_by<T>(items: &mut Vec<T>, compare: &dyn Fn(&T, &T) -> Ordering) {
    let mut places: Vec<usize> = (0..items.len()).collect();
    sort_places(&mut places, &|a, b| compare(&items[a], &items[b]));
    let mut old: Vec<Option<T>> = items.drain(..).map(Some).collect();
    items.extend(places.into_iter().filter_map(|i| old[i].take()));
}

fn sort_places(places: &mut [usize], compare: &dyn Fn(usize, usize) -> Ordering) {
    places.sort_unstable_by(|&a, &b| compare(a, b).then(a.cmp(&b)));
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        #[test]
        fn matches_the_standard_sort(mut items in prop::collection::vec((0u8..9, any::<u16>()), 0..80)) {
            let mut want = items.clone();
            want.sort_by_key(|i| i.0);
            sort_by(&mut items, &|a, b| a.0.cmp(&b.0));
            prop_assert_eq!(items, want);
        }
    }
}
