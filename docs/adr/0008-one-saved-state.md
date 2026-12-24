# 0008: The engine keeps one saved state

Status: accepted, 2026-12-23. Replaces [0002](0002-event-log-persistence.md).

## Context

The cart, saved items, orders and reviews of a visitor must survive a reload. The old way kept every event in a log and replayed the log on load. Replay time grew with each click. The log needed compaction, size limits and rules for old entries.

## Decision

The engine gives the whole state of the visitor as one text (`engine/src/save.rs`). The page keeps it in IndexedDB under the key `yardstick:shop`, with a revision id (`web/src/shop/store.ts`).

After each change, the page saves the text and tells the other tabs on a BroadcastChannel. A Web Lock allows one change at a time over all tabs.

`load` checks all of the text. It starts fresh when it cannot read the text or when the version differs. It drops products that are no longer sold and says so. Stock is saved as the difference from the catalogue file, so new numbers in the file stay right.

## Consequences

- The time to load does not grow with use.
- Undo and redo of the cart are part of the state, for the last 100 changes.
- A new shape of the text needs a new version number. Then old states are not read, and visitors start fresh.
- The state has no history. No one can replay how it came to be.
- A browser can refuse storage, for example in a private window. Then the store works until the tab closes.
