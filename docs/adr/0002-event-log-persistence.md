# 0002: Keep the visitor's store as an event log, replayed on load

Status: accepted, 2026-12-16

## Context

The visitor's cart, orders and history must survive a reload. The structures live in WASM memory, which is lost on reload.

## Decision

Every state change is an event (`CartAdd`, `CartUndo`, `Checkout`, `Viewed`, ...). The page appends each event to a log in IndexedDB. On load the engine replays the log to rebuild every structure. The log has a size cap; when it is reached the engine writes a compact snapshot of the current state as new events and starts a new log.

## Consequences

- Rebuilding indexes from a log is how real databases recover; the X-ray can show "replayed N events in M ms".
- The engine is deterministic: the same log gives the same state. Tests use this.
- Old logs must stay readable: events carry a version number.
