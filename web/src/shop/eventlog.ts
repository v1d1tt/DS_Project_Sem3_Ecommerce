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

type Compactable = Pick<SessionView, "cart" | "recent" | "order_events">;

/**
 * A log that rebuilds the current cart, the recently viewed list, every order
 * and the served list, and nothing else (the cart's undo history is dropped).
 * Views go oldest first so the newest ends up at the front of the LRU. The
 * engine gives the order events in their original order, each checkout with
 * the cart lines it took, so the same orders get the same numbers. The current
 * cart comes last, because every checkout empties it.
 */
export function compact(view: Compactable): SessionEvent[] {
  const viewed = [...view.recent].reverse().map((book): SessionEvent => ({ type: "viewed", v: 1, book }));
  const adds = view.cart.map((l): SessionEvent => ({ type: "cart_add", v: 1, book: l.book, qty: l.qty }));
  return [...viewed, ...view.order_events, ...adds];
}

/** Keep only entries that look like events; the engine does the real validation. */
export function readEvents(raw: unknown): SessionEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is SessionEvent => typeof e === "object" && e !== null && typeof (e as { type?: unknown }).type === "string");
}

/**
 * How the log stands with IndexedDB. This is a small state machine:
 *
 *   saving       --load fails-->   blocked       (never write over a log we could not read)
 *   blocked      --load works-->   saving
 *   saving       --write fails-->  write_failed  (the next event tries again)
 *   write_failed --write works-->  saving
 *
 * In `blocked` the shop keeps working in memory and nothing is written.
 */
export type LogStatus = "saving" | "write_failed" | "blocked";

export function createEventLog(storage: LogStorage, onStatus: (status: LogStatus) => void = () => {}, cap = LOG_CAP) {
  let events: SessionEvent[] = [];
  let status: LogStatus = "saving";
  // Every write waits for the one before it, so two quick clicks cannot lose an event.
  let chain: Promise<void> = Promise.resolve();

  function moveTo(next: LogStatus) {
    if (next === status) return;
    status = next;
    onStatus(next);
  }

  function enqueue() {
    if (status === "blocked") return;
    const snapshot = events.slice();
    chain = chain.then(() => storage.write(snapshot)).then(
      () => moveTo("saving"),
      () => moveTo("write_failed"),
    );
  }

  return {
    /** Read the saved log. A storage error is thrown to the caller, and the log stops writing. */
    async load(): Promise<SessionEvent[]> {
      try {
        events = readEvents(await storage.read());
      } catch (err) {
        events = [];
        moveTo("blocked");
        throw err;
      }
      moveTo("saving");
      return events.slice();
    },
    /** Add an event that the engine accepted. `view` is the state after it, used if the log must be compacted. */
    append(event: SessionEvent, view: Compactable) {
      events.push(event);
      if (events.length > cap) events = compact(view);
      enqueue();
    },
    /** Resolves when every queued write has finished. */
    flush: () => chain,
    size: () => events.length,
    status: () => status,
  };
}
