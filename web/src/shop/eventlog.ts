// The visitor's event log (ADR 0002): an array of events kept in IndexedDB.
// This file holds the parts that need no browser: the write queue and compaction.
import type { SessionEvent, SessionView } from "../engine/protocol";

export const LOG_KEY = "trie-true:events:v1";
/** When the log grows past this, it is replaced by a short log that rebuilds the same cart and shelf. */
export const LOG_CAP = 2000;

export interface LogStorage {
  read(): Promise<unknown>;
  write(events: SessionEvent[]): Promise<void>;
}

/**
 * A log that rebuilds the current cart and recently viewed list, and nothing
 * else (the undo history is dropped). Views go oldest first so the newest ends
 * up at the front of the LRU; each cart line becomes one add.
 */
export function compact(view: Pick<SessionView, "cart" | "recent">): SessionEvent[] {
  const viewed = [...view.recent].reverse().map((book): SessionEvent => ({ type: "viewed", v: 1, book }));
  const adds = view.cart.map((l): SessionEvent => ({ type: "cart_add", v: 1, book: l.book, qty: l.qty }));
  return [...viewed, ...adds];
}

/** Keep only entries that look like events; the engine does the real validation. */
export function readEvents(raw: unknown): SessionEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is SessionEvent => typeof e === "object" && e !== null && typeof (e as { type?: unknown }).type === "string");
}

export function createEventLog(storage: LogStorage, onWriteError: (err: unknown) => void = () => {}, cap = LOG_CAP) {
  let events: SessionEvent[] = [];
  // Every write waits for the one before it, so two quick clicks cannot lose an event.
  let chain: Promise<void> = Promise.resolve();

  function enqueue() {
    const snapshot = events.slice();
    chain = chain.then(() => storage.write(snapshot)).catch(onWriteError);
  }

  return {
    /** Read the saved log. A storage error is thrown to the caller. */
    async load(): Promise<SessionEvent[]> {
      events = readEvents(await storage.read());
      return events.slice();
    },
    /** Add an event that the engine accepted. `view` is the state after it, used if the log must be compacted. */
    append(event: SessionEvent, view: Pick<SessionView, "cart" | "recent">) {
      events.push(event);
      if (events.length > cap) events = compact(view);
      enqueue();
    },
    /** Resolves when every queued write has finished. */
    flush: () => chain,
    size: () => events.length,
  };
}
