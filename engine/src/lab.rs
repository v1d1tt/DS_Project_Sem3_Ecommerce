//! The Lab: each hand-written structure races its naive version on the same
//! synthetic data.
//!
//! One race builds the data once (not timed: the shop builds each structure
//! once too), then runs a fixed batch of operations on the structure and on
//! the naive version. Both sides count steps (the structure with the `Count`
//! tracer, the naive side by counting comparisons and moves the same way) and
//! are timed with a clock the caller passes in. The engine never reads the
//! clock itself: `std::time` panics in the browser's WebAssembly.
//!
//! Each side also feeds its answers into a [`Digest`], so the result can say
//! whether both sides gave the same answer on that batch.

use crate::avl::OrderTree;
use crate::graph::CoGraph;
use crate::heap::MinHeap;
use crate::history::History;
use crate::lab_data::{self, Rng};
use crate::lru::Lru;
use crate::topk::top_k;
use crate::trace::Count;
use crate::trie::{self, Trie};
use serde::Serialize;
use std::collections::{BTreeMap, VecDeque};

/// Every kind of race, in the order the Lab page lists them.
pub const KINDS: [&str; 7] = [
    "trie_prefix",
    "price_range",
    "lru",
    "undo",
    "order_queue",
    "bought_together",
    "top_k",
];

/// Steps and time for one side of a race.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Side {
    pub steps: u64,
    pub ms: f64,
}

/// The outcome of one race.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct RaceResult {
    pub kind: &'static str,
    /// Size of the data set.
    pub n: u32,
    /// How many operations the batch held.
    pub ops: u32,
    /// The hand-written structure.
    pub ours: Side,
    /// The naive version.
    pub naive: Side,
    /// One line on the cost of each side.
    pub explanation: &'static str,
    /// True when both sides gave the same answer to every operation.
    pub same_answer: bool,
}

/// Run one race. `now` returns the time in milliseconds.
///
/// `n` must be 1,000, 10,000 or 100,000 and `kind` one of [`KINDS`].
pub fn race(kind: &str, n: u32, seed: u64, now: impl Fn() -> f64) -> Result<RaceResult, String> {
    lab_data::check_size(n)?;
    match kind {
        "trie_prefix" => Ok(run::<TriePrefix>(n, seed, &now)),
        "price_range" => Ok(run::<PriceRange>(n, seed, &now)),
        "lru" => Ok(run::<LruAccess>(n, seed, &now)),
        "undo" => Ok(run::<Undo>(n, seed, &now)),
        "order_queue" => Ok(run::<OrderQueue>(n, seed, &now)),
        "bought_together" => Ok(run::<BoughtTogether>(n, seed, &now)),
        "top_k" => Ok(run::<TopK>(n, seed, &now)),
        other => Err(format!("unknown race: {other}")),
    }
}

fn run<R: Race>(n: u32, seed: u64, now: &impl Fn() -> f64) -> RaceResult {
    let mut fixture = R::new(n, seed);
    let mut count = Count::default();
    let t0 = now();
    let ours = fixture.ours(&mut count);
    let t1 = now();
    let mut steps = 0;
    let naive = fixture.naive(&mut steps);
    let t2 = now();
    RaceResult {
        kind: R::KIND,
        n,
        ops: fixture.ops(),
        ours: Side {
            steps: count.0,
            ms: (t1 - t0).max(0.0),
        },
        naive: Side {
            steps,
            ms: (t2 - t1).max(0.0),
        },
        explanation: R::EXPLANATION,
        same_answer: ours == naive,
    }
}

/// A fingerprint of every answer a side gave, in order. Equal digests mean
/// equal answers (a clash is possible in theory and does not matter here).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Digest(u64);

impl Digest {
    pub fn new() -> Self {
        Self(0xcbf2_9ce4_8422_2325)
    }

    pub fn add(&mut self, v: u64) {
        self.0 = (self.0 ^ v).wrapping_mul(0x0000_0100_0000_01b3);
    }

    /// Mark the end of one operation's answer.
    pub fn end(&mut self) {
        self.add(u64::MAX);
    }
}

impl Default for Digest {
    fn default() -> Self {
        Self::new()
    }
}

/// One pair to race. `new` builds the data for both sides; `ours` and `naive`
/// run the batch once each (they change the fixture, so run each once).
pub trait Race {
    const KIND: &'static str;
    const EXPLANATION: &'static str;
    fn new(n: u32, seed: u64) -> Self;
    fn ops(&self) -> u32;
    /// Run the batch on the hand-written structure.
    fn ours(&mut self, count: &mut Count) -> Digest;
    /// Run the batch on the naive version; `steps` counts comparisons and moves.
    fn naive(&mut self, steps: &mut u64) -> Digest;
}

// ---- trie prefix search ----------------------------------------------------

/// Titles of `n` synthetic books; a prefix query returns the books with a
/// word that starts with it.
pub struct TriePrefix {
    trie: Trie,
    words: Vec<(String, u32)>,
    queries: Vec<String>,
}

impl Race for TriePrefix {
    const KIND: &'static str = "trie_prefix";
    const EXPLANATION: &'static str =
        "Trie: O(prefix + matches) per query. Scan: O(all words) per query.";

    fn new(n: u32, seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let mut words = Vec::new();
        for (book, title) in lab_data::titles(&mut rng, n).iter().enumerate() {
            words.extend(trie::words(title).map(|w| (w, book as u32)));
        }
        let mut trie = Trie::new();
        let mut quiet = Count::default();
        for (word, book) in &words {
            trie.insert(word, *book, 1, &mut quiet);
        }
        // Two syllables of a real word: a prefix that has at least one match.
        let queries = (0..100)
            .map(|_| {
                let (word, _) = &words[rng.below(words.len() as u32) as usize];
                word.chars().take(4).collect()
            })
            .collect();
        Self {
            trie,
            words,
            queries,
        }
    }

    fn ops(&self) -> u32 {
        self.queries.len() as u32
    }

    fn ours(&mut self, count: &mut Count) -> Digest {
        let mut digest = Digest::new();
        for q in &self.queries {
            let mut books: Vec<u32> = self
                .trie
                .collect(q, count)
                .iter()
                .map(|hit| hit.book)
                .collect();
            books.sort_unstable();
            for b in books {
                digest.add(u64::from(b));
            }
            digest.end();
        }
        digest
    }

    fn naive(&mut self, steps: &mut u64) -> Digest {
        let mut digest = Digest::new();
        for q in &self.queries {
            *steps += self.words.len() as u64;
            let mut last = None;
            for (word, book) in &self.words {
                if word.starts_with(q.as_str()) && last != Some(*book) {
                    last = Some(*book);
                    digest.add(u64::from(*book));
                }
            }
            digest.end();
        }
        digest
    }
}

// ---- price range -----------------------------------------------------------

/// `n` book prices in cents; a query asks for the books in a price window.
pub struct PriceRange {
    tree: OrderTree,
    items: Vec<(u32, u32)>,
    windows: Vec<(u32, u32)>,
}

impl Race for PriceRange {
    const KIND: &'static str = "price_range";
    const EXPLANATION: &'static str =
        "Price tree: O(log n + matches) per range. Filter then sort: O(n + m log m).";

    fn new(n: u32, seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let items: Vec<(u32, u32)> = (0..n).map(|id| (200 + rng.below(19_800), id)).collect();
        let mut tree = OrderTree::new();
        let mut quiet = Count::default();
        for &item in &items {
            tree.insert(item, &mut quiet);
        }
        // A window of about 1% of the price range.
        let windows = (0..100)
            .map(|_| {
                let lo = 200 + rng.below(19_800 - 200);
                (lo, lo + 200)
            })
            .collect();
        Self {
            tree,
            items,
            windows,
        }
    }

    fn ops(&self) -> u32 {
        self.windows.len() as u32
    }

    fn ours(&mut self, count: &mut Count) -> Digest {
        let mut digest = Digest::new();
        for &(lo, hi) in &self.windows {
            for (price, id) in self.tree.range((lo, 0), (hi, u32::MAX), count) {
                digest.add((u64::from(price) << 32) | u64::from(id));
            }
            digest.end();
        }
        digest
    }

    fn naive(&mut self, steps: &mut u64) -> Digest {
        let mut digest = Digest::new();
        for &(lo, hi) in &self.windows {
            *steps += self.items.len() as u64;
            let mut found: Vec<(u32, u32)> = self
                .items
                .iter()
                .copied()
                .filter(|&(price, _)| lo <= price && price <= hi)
                .collect();
            found.sort_by(|a, b| {
                *steps += 1;
                a.cmp(b)
            });
            for (price, id) in found {
                digest.add((u64::from(price) << 32) | u64::from(id));
            }
            digest.end();
        }
        digest
    }
}

// ---- LRU cache -------------------------------------------------------------

/// A cache that holds `n` entries, hit by 2,000 reads; a miss stores the key.
pub struct LruAccess {
    lru: Lru<u32, u32>,
    deque: VecDeque<u32>,
    capacity: usize,
    reads: Vec<u32>,
}

impl Race for LruAccess {
    const KIND: &'static str = "lru";
    const EXPLANATION: &'static str = "Lru: O(1) per read (map and linked list). Deque: O(n) to find the key, then move it to the front.";

    fn new(n: u32, seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let capacity = n as usize;
        let mut lru = Lru::new(capacity);
        let mut deque = VecDeque::with_capacity(capacity + 1);
        let mut quiet = Count::default();
        for key in 0..n {
            lru.put(key, key, &mut quiet);
            deque.push_front(key);
        }
        // Keys run over twice the cache size; most reads go to a hot half of the cache.
        let reads = (0..2_000)
            .map(|_| {
                if rng.chance(80) {
                    rng.below(n / 2)
                } else {
                    rng.below(2 * n)
                }
            })
            .collect();
        Self {
            lru,
            deque,
            capacity,
            reads,
        }
    }

    fn ops(&self) -> u32 {
        self.reads.len() as u32
    }

    fn ours(&mut self, count: &mut Count) -> Digest {
        let mut digest = Digest::new();
        for &key in &self.reads {
            if self.lru.get(&key, count).is_some() {
                digest.add(1);
            } else {
                digest.add(0);
                if let Some((evicted, _)) = self.lru.put(key, key, count) {
                    digest.add(u64::from(evicted));
                }
            }
            digest.end();
        }
        digest
    }

    fn naive(&mut self, steps: &mut u64) -> Digest {
        let mut digest = Digest::new();
        for &key in &self.reads {
            let len = self.deque.len();
            match self.deque.iter().position(|&k| k == key) {
                Some(at) => {
                    digest.add(1);
                    // Looked at `at + 1` keys; removing shifts the shorter side.
                    *steps += at as u64 + 1 + at.min(len - 1 - at) as u64;
                    self.deque.remove(at);
                    self.deque.push_front(key);
                }
                None => {
                    digest.add(0);
                    *steps += len as u64;
                    if len == self.capacity {
                        if let Some(evicted) = self.deque.pop_back() {
                            digest.add(u64::from(evicted));
                        }
                        *steps += 1;
                    }
                    self.deque.push_front(key);
                    *steps += 1;
                }
            }
            digest.end();
        }
        digest
    }
}

// ---- undo ------------------------------------------------------------------

/// A cart line: which item changed and by how much.
type Command = (u32, i32);
const CART_LINES: usize = 256;

fn apply(state: &mut [i64], (item, delta): Command, sign: i64) {
    state[item as usize] += sign * i64::from(delta);
}

/// `n` cart commands have been done; the batch undoes the last 100.
pub struct Undo {
    history: History<Command>,
    commands: Vec<Command>,
    state: Vec<i64>,
    undos: u32,
}

impl Race for Undo {
    const KIND: &'static str = "undo";
    const EXPLANATION: &'static str = "History: O(1) per undo (pop one command, apply its inverse). Replay: O(commands) per undo.";

    fn new(n: u32, seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let commands: Vec<Command> = (0..n)
            .map(|_| (rng.below(CART_LINES as u32), rng.below(9) as i32 - 4))
            .collect();
        let mut history = History::new();
        let mut state = vec![0; CART_LINES];
        let mut quiet = Count::default();
        for &cmd in &commands {
            apply(&mut state, cmd, 1);
            history.record(cmd, &mut quiet);
        }
        Self {
            history,
            commands,
            state,
            undos: 100,
        }
    }

    fn ops(&self) -> u32 {
        self.undos
    }

    fn ours(&mut self, count: &mut Count) -> Digest {
        use crate::trace::Tracer;
        let mut digest = Digest::new();
        for _ in 0..self.undos {
            let Some(cmd) = self.history.undo(count) else {
                break;
            };
            apply(&mut self.state, cmd, -1);
            count.step(cmd.0, "apply-inverse", || format!("line {}", cmd.0));
            digest.add(self.state[cmd.0 as usize] as u64);
            digest.end();
        }
        for &v in &self.state {
            digest.add(v as u64);
        }
        digest
    }

    fn naive(&mut self, steps: &mut u64) -> Digest {
        let mut digest = Digest::new();
        let mut state = vec![0; CART_LINES];
        for _ in 0..self.undos {
            let Some(cmd) = self.commands.pop() else {
                break;
            };
            // Undo by starting from nothing and doing every remaining command again.
            state.fill(0);
            for &c in &self.commands {
                apply(&mut state, c, 1);
            }
            *steps += self.commands.len() as u64;
            digest.add(state[cmd.0 as usize] as u64);
            digest.end();
        }
        for &v in &state {
            digest.add(v as u64);
        }
        digest
    }
}

// ---- order queue -----------------------------------------------------------

/// An order: `(due time, order id)`. The earliest due time goes first.
type Order = (u32, u32);

/// `n` orders wait; the batch adds 1,000 new orders and takes the next one
/// after each, so 2,000 operations.
pub struct OrderQueue {
    heap: MinHeap<Order>,
    /// Sorted from the latest due time to the earliest, so the next order is at the end.
    sorted: Vec<Order>,
    arrivals: Vec<Order>,
}

impl Race for OrderQueue {
    const KIND: &'static str = "order_queue";
    const EXPLANATION: &'static str = "Min-heap: O(log n) per push and pop. Sorted list: O(n) per insert, because later items shift.";

    fn new(n: u32, seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let waiting: Vec<Order> = (0..n).map(|id| (rng.below(1_000_000), id)).collect();
        let mut heap = MinHeap::new();
        let mut quiet = Count::default();
        for &o in &waiting {
            heap.push(o, &mut quiet);
        }
        let mut sorted = waiting;
        sorted.sort_unstable_by(|a, b| b.cmp(a));
        let arrivals = (0..1_000).map(|i| (rng.below(1_000_000), n + i)).collect();
        Self {
            heap,
            sorted,
            arrivals,
        }
    }

    fn ops(&self) -> u32 {
        2 * self.arrivals.len() as u32
    }

    fn ours(&mut self, count: &mut Count) -> Digest {
        let mut digest = Digest::new();
        for &o in &self.arrivals {
            self.heap.push(o, count);
            if let Some((due, id)) = self.heap.pop(count) {
                digest.add((u64::from(due) << 32) | u64::from(id));
            }
        }
        digest
    }

    fn naive(&mut self, steps: &mut u64) -> Digest {
        let mut digest = Digest::new();
        for &o in &self.arrivals {
            // Binary search for the slot (one comparison per probe), then shift
            // everything after it one place.
            let at = self.sorted.partition_point(|x| {
                *steps += 1;
                *x > o
            });
            *steps += (self.sorted.len() - at) as u64;
            self.sorted.insert(at, o);
            if let Some((due, id)) = self.sorted.pop() {
                *steps += 1;
                digest.add((u64::from(due) << 32) | u64::from(id));
            }
        }
        digest
    }
}

// ---- bought together -------------------------------------------------------

const NEIGHBOURS: usize = 5;

/// `n` baskets of two to four books out of `max(100, n / 50)`; a question asks
/// which books were most often bought with one book.
pub struct BoughtTogether {
    graph: CoGraph,
    baskets: Vec<Vec<u32>>,
    questions: Vec<u32>,
}

impl Race for BoughtTogether {
    const KIND: &'static str = "bought_together";
    const EXPLANATION: &'static str = "Graph: read one neighbour list, O(degree) per question. Brute force: go through every basket, O(all baskets).";

    fn new(n: u32, seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let books = (n / 50).max(100);
        let hot = (books / 10).max(1);
        // Half of all picks go to a tenth of the books, so some books sell together a lot.
        let pick = |rng: &mut Rng| {
            if rng.chance(50) {
                rng.below(hot)
            } else {
                rng.below(books)
            }
        };
        let mut graph = CoGraph::new(books as usize);
        let mut quiet = Count::default();
        let mut baskets = Vec::with_capacity(n as usize);
        for _ in 0..n {
            let size = 2 + rng.below(3) as usize;
            let mut basket: Vec<u32> = Vec::with_capacity(size);
            while basket.len() < size {
                let id = pick(&mut rng);
                if !basket.contains(&id) {
                    basket.push(id);
                }
            }
            graph.add_basket(&basket, &mut quiet);
            baskets.push(basket);
        }
        let questions = (0..50).map(|_| rng.below(hot)).collect();
        Self {
            graph,
            baskets,
            questions,
        }
    }

    fn ops(&self) -> u32 {
        self.questions.len() as u32
    }

    fn ours(&mut self, count: &mut Count) -> Digest {
        let mut digest = Digest::new();
        for &book in &self.questions {
            for (other, weight) in self.graph.neighbours(book, NEIGHBOURS, count) {
                digest.add((u64::from(other) << 32) | u64::from(weight));
            }
            digest.end();
        }
        digest
    }

    fn naive(&mut self, steps: &mut u64) -> Digest {
        let mut digest = Digest::new();
        for &book in &self.questions {
            let mut together: BTreeMap<u32, u32> = BTreeMap::new();
            for basket in &self.baskets {
                match basket.iter().position(|&b| b == book) {
                    Some(at) => {
                        *steps += at as u64 + 1;
                        for &other in basket.iter().filter(|&&b| b != book) {
                            *together.entry(other).or_insert(0) += 1;
                            *steps += 1;
                        }
                    }
                    None => *steps += basket.len() as u64,
                }
            }
            let mut ranked: Vec<(u32, u32)> = together.into_iter().collect();
            ranked.sort_by(|a, b| {
                *steps += 1;
                b.1.cmp(&a.1).then(a.0.cmp(&b.0))
            });
            ranked.truncate(NEIGHBOURS);
            for (other, weight) in ranked {
                digest.add((u64::from(other) << 32) | u64::from(weight));
            }
            digest.end();
        }
        digest
    }
}

// ---- top k -----------------------------------------------------------------

const TOP: usize = 10;

/// `n` scored books; the batch finds the best ten, ten times over.
pub struct TopK {
    items: Vec<(u32, u32)>,
    repeats: u32,
}

impl Race for TopK {
    const KIND: &'static str = "top_k";
    const EXPLANATION: &'static str = "Top-k: one pass with a size-k heap, O(n log k). Full sort: O(n log n). Top-k steps count each item looked at and decided on.";

    fn new(n: u32, seed: u64) -> Self {
        let mut rng = Rng::new(seed);
        let items = (0..n).map(|id| (rng.below(10_000), id)).collect();
        Self { items, repeats: 10 }
    }

    fn ops(&self) -> u32 {
        self.repeats
    }

    fn ours(&mut self, count: &mut Count) -> Digest {
        let mut digest = Digest::new();
        for _ in 0..self.repeats {
            for (score, id) in top_k(self.items.iter().copied(), TOP, count) {
                digest.add((u64::from(score) << 32) | u64::from(id));
            }
            digest.end();
        }
        digest
    }

    fn naive(&mut self, steps: &mut u64) -> Digest {
        let mut digest = Digest::new();
        for _ in 0..self.repeats {
            let mut all = self.items.clone();
            // Best first: high score, then low id.
            all.sort_by(|a, b| {
                *steps += 1;
                b.0.cmp(&a.0).then(a.1.cmp(&b.1))
            });
            for &(score, id) in all.iter().take(TOP) {
                digest.add((u64::from(score) << 32) | u64::from(id));
            }
            digest.end();
        }
        digest
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    /// A clock for native tests.
    fn clock() -> impl Fn() -> f64 {
        let start = Instant::now();
        move || start.elapsed().as_secs_f64() * 1000.0
    }

    #[test]
    fn every_kind_agrees_and_the_structure_takes_fewer_steps() {
        for kind in KINDS {
            let r = race(kind, 1_000, 42, clock()).unwrap();
            assert_eq!(r.kind, kind);
            assert_eq!(r.n, 1_000);
            assert!(r.ops > 0, "{kind}");
            assert!(r.same_answer, "{kind}: the two sides disagree");
            assert!(r.ours.steps > 0, "{kind}: ours counted nothing");
            assert!(
                r.ours.steps < r.naive.steps,
                "{kind}: ours {} naive {}",
                r.ours.steps,
                r.naive.steps
            );
            assert!(r.ours.ms >= 0.0 && r.naive.ms >= 0.0);
            assert!(!r.explanation.is_empty());
        }
    }

    #[test]
    fn the_gap_grows_with_size() {
        // The point of the Lab: the naive side scales worse, so the step ratio widens.
        for kind in ["trie_prefix", "price_range", "lru", "undo", "order_queue"] {
            let small = race(kind, 1_000, 3, || 0.0).unwrap();
            let big = race(kind, 10_000, 3, || 0.0).unwrap();
            assert!(big.same_answer, "{kind}");
            let ratio = |r: &RaceResult| r.naive.steps as f64 / r.ours.steps as f64;
            assert!(ratio(&big) > ratio(&small), "{kind}");
        }
    }

    #[test]
    fn same_seed_same_steps() {
        for kind in KINDS {
            let a = race(kind, 1_000, 9, || 0.0).unwrap();
            let b = race(kind, 1_000, 9, || 0.0).unwrap();
            assert_eq!((a.ours.steps, a.naive.steps), (b.ours.steps, b.naive.steps));
        }
    }

    #[test]
    fn a_fixed_clock_gives_zero_milliseconds() {
        let r = race("top_k", 1_000, 1, || 5.0).unwrap();
        assert_eq!((r.ours.ms, r.naive.ms), (0.0, 0.0));
    }

    #[test]
    fn a_clock_that_runs_backwards_never_gives_negative_time() {
        let t = std::cell::Cell::new(10.0);
        let r = race("top_k", 1_000, 1, || {
            t.set(t.get() - 1.0);
            t.get()
        })
        .unwrap();
        assert!(r.ours.ms >= 0.0 && r.naive.ms >= 0.0);
    }

    #[test]
    fn bad_input_is_an_error_not_a_panic() {
        assert!(race("nope", 1_000, 1, || 0.0).is_err());
        assert!(race("", 1_000, 1, || 0.0).is_err());
        for n in [0, 1, 999, 2_000, 100_001, u32::MAX] {
            let err = race("lru", n, 1, || 0.0).unwrap_err();
            assert!(err.contains("size must be"), "{err}");
        }
    }

    #[test]
    fn the_naive_sides_are_right_on_a_tiny_case() {
        // Undo: replaying everything gives the state the history gets by popping.
        let mut u = Undo::new(1_000, 5);
        let (mut c, mut s) = (Count::default(), 0);
        assert_eq!(u.ours(&mut c), u.naive(&mut s));
        // Ours takes three steps per undo: pop, push, apply.
        assert_eq!(c.0, 300);
        // Naive replays 999, 998, ... commands.
        assert_eq!(s, (900..1_000).sum::<u64>());
    }

    #[test]
    fn lru_steps_by_hand() {
        // The deque scan costs at most the cache size plus a shift per read.
        let r = race("lru", 1_000, 11, || 0.0).unwrap();
        assert!(r.naive.steps <= r.ops as u64 * (1_000 + 1_000 + 2));
        // Ours: one lookup step per read, plus at most three for a miss and its eviction.
        assert!(r.ours.steps <= r.ops as u64 * 5);
    }

    proptest::proptest! {
        #![proptest_config(proptest::prelude::ProptestConfig::with_cases(6))]

        /// Whatever the seed, both sides of every race give the same answers.
        #[test]
        fn any_seed_gives_the_same_answer(seed in 1u64..u64::MAX) {
            for kind in KINDS {
                let r = race(kind, 1_000, seed, || 0.0).unwrap();
                proptest::prop_assert!(r.same_answer, "{}", kind);
            }
        }
    }

    #[test]
    #[ignore = "slow: runs every kind at the largest size"]
    fn largest_size_agrees() {
        for kind in KINDS {
            let r = race(kind, 100_000, 42, clock()).unwrap();
            assert!(r.same_answer, "{kind}");
            assert!(r.ours.steps < r.naive.steps, "{kind}");
            println!(
                "{kind}: ours {} steps {:.2} ms, naive {} steps {:.2} ms",
                r.ours.steps, r.ours.ms, r.naive.steps, r.naive.ms
            );
        }
    }
}
