# Working on Yardstick

- Plan: `docs/PRD.md`. Words: `GLOSSARY.md`. Decisions: `docs/adr/`. Per-slice notes: `docs/learning/`.
- One branch and one PR per slice (`slice/NN-name`, title "Slice NN: ..."), cut from `origin/main`.
- Merge rights: granted by the owner on 2026-12-16 (free-hand brief). Turn on auto-merge for each slice PR; it merges when the required check "Lint and test" passes.
- Commits are under the owner's git identity only. No AI attribution lines in commits or PR text.
- Run `npm run check` before a push. Every structure in `engine/src/` needs a property test against a reference.
- The engine crate must not depend on wasm-bindgen or any browser type.
- Products live in `catalog/products/<department>/<slug>.json`.
- The page types (`web/src/engine/types.ts`) and the pages (`dist/`) are generated. Do not edit them by hand.
- The site never names a data structure or an algorithm.
- Parts of finished pages have no inline style: no `style` attribute and no `v-show`.
- A colour never stands without its measure in text.
