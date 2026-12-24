# 0002: Keep the visitor's store as an event log, replayed on load

Status: replaced by [0008](0008-one-saved-state.md) on 2026-12-23. Accepted on 2026-12-16; limits, compaction and catalog check added the same day.

## Context

The visitor's cart, orders and history must survive a reload. The structures live in WASM memory, which is lost on reload.

## Decision

Every state change is an event (`CartAdd`, `CartUndo`, `Checkout`, `Viewed`, ...). The page appends each event the engine accepted to a log in IndexedDB. On load the engine replays the log to rebuild every structure.

- **Catalog check.** Events name books by their index in the catalog. The page saves the log together with the engine's catalog fingerprint (an FNV-1a hash of the book ids in order). On load, if the saved fingerprint differs, or the log is from before logs carried one, the page drops the log, starts fresh and tells the visitor in one sentence.
- **Damaged entries.** The bridge reads each entry on its own. An entry that is not a valid event, or an event the engine refuses, is skipped and counted; the rest of the log still replays.
- **Linear replay.** Events are applied without building a view; one view is built at the end.
- **Compaction.** When the page's log passes 2,000 events, the page asks the engine to compact. The engine makes the shortest log that rebuilds the session (recent books, every order event, then the cart) and replaces its own session with a replay of that log, so the live session and a reload are the same, undo and redo included. The page writes that log in place of the old one.
- **Size cap.** The engine refuses a log of more than 5,000 entries as a whole. The page never writes one, so it is damaged or hand-made. Keeping only the newest entries was rejected: it would drop the cart lines that earlier checkouts need and rebuild a different session without saying so. After a refused (or otherwise failed) replay the page offers "Reset saved session", which deletes the log and reloads.
- **Bounded state.** So that a compacted log always fits under the cap, undo keeps the last 100 cart changes, the served stack keeps the last 100 orders, and the order journal keeps at most 4,000 events (new orders and serves are refused past it).

## Consequences

- Rebuilding indexes from a log is how real databases recover; the X-ray can show "replayed N events in M ms".
- The engine is deterministic: the same log gives the same state. Tests use this.
- Old logs must stay readable: events carry a version number. A catalog change is the exception: it drops the log, because the indexes in it would point at other books.
- Compaction rebuilds the undo history from the compact log, so after it undo can only take back the cart lines one by one. This happens once every 2,000 events.
- A visitor who fills the order journal (4,000 order events) can no longer place or serve orders. The refusal says so in one sentence with a "Start over" button, which clears the log and reloads, like "Reset saved session".
