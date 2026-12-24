# Slice 09: search

## What the visitor gets

One search box that reads typing mistakes, words with the same meaning, and limits such as a price or a width. It offers searches, categories and products while the shopper types. When nothing matches, the page says which limit is in the way and shows what comes close.

## How it flows

The example is `red sofa under $700 max 2 m wide`.

1. `web/src/parts/SearchField.vue` sends the text to `/search?q=...`. The loader in `web/src/router.ts` calls `browse` in the worker.
2. `engine/src/text.rs` `tokens` cuts the text into words, numbers and signs. It makes letters lower case, folds accents and keeps the place of each token.
3. `engine/src/limits.rs` `read` finds the limits: `under $700` is a price up to 70000 cents, and `max 2 m wide` is a width up to 2000 mm. It knows many ways to say a limit: `no more than $50`, `$50 or less`, `<50`, `about 1 m wide`, `5 ft 6 in`. A number after `under` without a unit is money, but not in `under 60 pieces`.
4. `engine/src/find.rs` `find` treats `red` as a possible colour. It becomes a filter only if a product with the other words is red. A colour word that stands inside a product name, as in 'red sun canvas', stays part of the name.
5. `engine/src/search.rs` `Search::repair` checks each word that nothing is called. It splits `bathmat` when a thing in the store is a mat and has the word `bath`. Then `matches` gives points to products.
6. `engine/src/filters.rs` `sets` joins the limits from the text with the filters of the page.
7. The page gets the cards, and one reading for each limit. A reading holds the text that is left when the shopper removes it, so a chip can take the limit away.
8. The answer on the real catalogue is one product: the Edgeware low armchair in brick. It has the keyword 'single sofa', so it counts as a sofa.

Points. A word scores by the field it was found in: name 80, category 60, keyword and maker 50, colour 40, the rest of a name after 'with' or a comma 40, material, department and attribute 30, summary 10. The word that says what the thing is adds 20, and 10 more when it alone is the name of the category. So 'bed' shows the category 'Beds' before 'Pet beds'. The points are multiplied by how sure the match is: exact 100, start of a word 60 to 70, synonym 45. A repaired word gets 30% of these. Words that follow each other in a name add 3,000 points. In the sort 'Best match', sales add at most 800 points, so they only decide near ties.

What the shopper wants. `head` in `engine/src/search.rs` finds the word of a name that says what the thing is: in 'sofa throw' it is 'throw'. `asked` does the same for the query: it takes the last word that names a thing. Only things that are this count; the other words can stand anywhere in the texts. If no such thing has all the words, a looser count runs. It takes a floor lamp for 'lamp shelf', but no pendant for a 'glass table', although its keywords have 'dining table light'. If that fails too, the page shows the things without the missing word and says so: for 'gaming chair' it shows chairs. For 'yoga block' it shows the category 'Yoga and stretching', because no category is called 'block'. A word before 'room' names no thing: 'living room' finds everything for that room.

Passing mentions. After the count, a product with less than a fifth of the best points drops out. A pressure cooker has 'weights' in its text, but it is no answer next to dumbbells.

Typing mistakes. A word of 4 to 7 letters may have one mistake, a longer word two. A mistake is one letter too many, one too few, one wrong, or two swapped neighbours. The best repair has the fewest mistakes, then the most use. A word of up to 7 letters keeps its first letter, so `drill` does not become `grill`. `sneekers` becomes `sneakers`, and the page says so.

Synonyms stand in `catalog/synonyms.json`. Each group has a list of products of its own, so `couch` costs the same as `sofa`.

Suggestions. `engine/src/suggest.rs` `suggest` takes category names and keywords that start with the text, and it completes the last word. The limits stay in the text, so `black boo` offers `black boots`. It keeps an idea only if the idea finds something. The box asks from two characters on, and it drops an answer that arrives after a newer one.

Nothing found. `engine/src/rescue.rs` `rescue` runs the same query with one limit less and keeps at most four that find something. `near` shows up to eight products that miss the limits by the least. `web/src/list/NoMatch.vue` draws both. For `kettle under $1` it offers to leave out `under $1`, which gives 1 product.

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| Own search in Rust 1.100.1, compiled to WebAssembly | Algolia, Meilisearch, a search in TypeScript | No service, no key and no cost. The engine already ran in the browser |
| Inverted index plus a trie | A scan of all texts for each key press | A word lookup does not read the catalogue again |
| Synonyms and keywords as catalogue data | A language model | A person can read and fix them |
| Limits read by rules | Free text only | The shopper writes what a filter would say |

## What went wrong

- `sofa` found sofa throws first. A word that names a kind of product now counts for that kind only.
- Three rows of the first test table expected results that the store could not give. They were replaced (`engine/tests/search.rs`).
- `no more than $50` was read as `more than $50`, the opposite. A table of limits only had the forms that we thought of. `engine/tests/search.rs` now also checks the price of each result.
- `drill` became `grill` and showed a grill pan. No result is the honest answer.
- A keyword can still mislead. `cup` puts 'Cup drawer pull' first, because one of its keywords is 'drawer cup'.

## The structure behind it

- Inverted index (`engine/src/search.rs`): each word stem has a list of products sorted by product, with a weight. A query reads the lists of its words and adds points in an array of size n. The test compares the lists with a scan of all texts.
- Trie (`engine/src/trie.rs`): `get` costs O(L log c) for a word of L letters with c children in a node. `under` also walks the branch below the prefix.
- Edit distance on the trie (`near`): one row of the distance table for each node, O(L) each. It leaves a branch when no word below can be close enough. The test compares it with the full table against every word.
- Query words are capped at 16 and the text at 300 bytes, so a pasted page cannot make the engine slow.
- `engine/tests/search.rs` holds 136 things that shoppers type. A right product must be in the first five. For 16 plain words the first result must be the thing itself, and a product that only mentions the word must not show.

## Interview questions

**Why a trie and not only a hash map of words?**
A hash map answers 'is this word known'. The trie also answers 'which words start with these letters' and 'which words are one mistake away'. The second walk drops whole branches, so it does not compare the query with every word.

**How do you keep a repair from changing a correct word?**
A word is repaired only when the store knows nothing about it: no exact match, no synonym and no longer word that starts with it. Short words are left alone. The page shows 'We read sneekers as sneakers', so the shopper sees the change.

**How are the weights chosen? Would this scale?**
They are hand-set constants, and the 136 test queries guard them. There is no learning from clicks, because there is no server to collect them. With real traffic, the next step is to log queries with no result and tune from them.

**What happens with 100,000 products?**
A browse takes 1.1 to 2.1 ms and a suggestion 1.1 to 5.2 ms in the benchmark (`docs/benchmarks.md`). That is native code on one machine. In a phone browser it is slower, and the score array grows with the catalogue.

**Where is the search weak?**
It only knows English plurals by simple rules, and its synonyms are a hand-written list. The last word that names a thing decides, which is right for 'desk chair' but not for every pair of words: 'sofa bed' finds a dog bed, because one of them has the keyword 'sofa dog bed'. It also has no list of English words, so 'fridge' is still read as 'fringe'.
