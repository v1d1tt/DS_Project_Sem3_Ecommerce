# Slice 02: shelf and trie search

## What was built

The shelf lists all 200 books with covers drawn as SVG typography. Typing in the search box narrows the shelf on every keystroke, offers an inline completion (Tab accepts it), and keeps the query in the URL. The X-ray panel shows the walk through the trie, the step count, the engine time, and how many more steps a naive scan needed for the same answer.

## How it flows

1. `web/src/pages/ShelfPage.vue` watches the query and calls `engine().call("search", q)`. Each call gets a number; a reply to an older keystroke is dropped (`latest`), so a slow reply never overwrites a newer one.
2. `engine/src/search.rs` `search()` splits the query into terms (`terms()`: at most 64 characters and 6 words; stop words dropped except the last word, which may still be half typed).
3. For each term, `engine/src/trie.rs` `Trie::collect()` walks one node per letter (`find()`), then visits the subtree under that node with an explicit stack and gathers `(book, weight)` hits. A book must match every term; scores add up (title 3, author/translator 2, culture/kind/era/tags 1, +1 for an exact word).
4. `Trie::complete()` reads the `best` word stored at the prefix node: the most common word in the subtree. `insert()` keeps `best` correct by walking back up the path after each insert, so a completion costs one walk, not a subtree search.
5. `search::naive()` answers the same query by checking every word of every book, counting comparisons with the `Count` tracer. The page puts both numbers in the X-ray (`web/src/xray/XrayPanel.vue`).

## Design choices

- **Children as a sorted `Vec<(char, u32)>`, not a `HashMap`.** Most nodes have 1-3 children; a binary search over a few entries is faster and far smaller than a hash map per node.
- **Arena of nodes with `u32` ids.** No `Box` chains, no `unsafe`, and the id is what the X-ray shows.
- **Accent folding** (`normalize`): "Hávamál" is found by typing "hava".
- **Covers as SVG text**, coloured by culture and patterned by kind: no images to license, and they scale.

## Tests

- Property tests (proptest): random words and prefixes, the trie returns exactly the books a `starts_with` scan returns; the completion equals a brute-force "most common word" with the same tie rule; on the real catalog, random queries return the same set as `naive()`.
- Playwright: typing narrows the shelf and fills the X-ray; Tab completes; the query survives a reload; HTML in the query is shown as text; the X-ray opens as a sheet on a phone.

## Interview questions

**What is the time cost of a prefix search here?**
O(L) to walk L letters, plus O(S) to collect the subtree of size S. The completion is O(L) because each node stores its best word. A scan is O(total words) for every keystroke.

**Why store the best word in every node instead of searching the subtree?**
Space for time: one `(count, node)` pair per node lets every keystroke answer in O(L). The cost moves to insert, which walks the path back up once.

**How do you stop a slow reply from showing stale results?**
Each request gets an increasing number; the page keeps only the reply whose number is the latest.
