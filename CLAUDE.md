# Working on Trie & True

- Plan: `docs/PRD.md`. Words: `GLOSSARY.md`. Decisions: `docs/adr/`. Per-slice notes: `docs/learning/`.
- One branch and one PR per slice (`slice/NN-name`, title "Slice NN: ..."), cut from `origin/main`.
- Merge rights: granted by the owner on 2026-12-16 (free-hand brief). Turn on auto-merge for each slice PR; it merges when the required check "Lint and test" passes.
- Commits are under the owner's git identity only. No AI attribution lines in commits or PR text.
- Run `npm run check` before a push. Every structure in `engine/src/` needs a property test against a reference.
- The engine crate must not depend on wasm-bindgen or any browser type.
