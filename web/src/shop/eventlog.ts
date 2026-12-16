// The visitor's event log (ADR 0002): the events, kept in IndexedDB with the
// catalog they name books from. This file holds the parts that need no
// browser: reading a saved log, the write queue and the compaction trigger.
import type { SessionEvent } from "../engine/protocol";

export const LOG_KEY = "trie-true:events:v1";
/** When the log grows past this, the engine gives a short log that rebuilds the same session. */
export const LOG_CAP = 2000;

/**
 * What is saved. Events name books by catalog index, so a log is only valid
 * for the catalog it was written with: `catalog` is the engine's fingerprint
 * of the book ids. Entries stay `unknown` until the engine has read them.
 */
export interface SavedLog {
  catalog: string;
  events: unknown[];
}

export interface LogStorage {
  read(): Promise<unknown>;
  write(log: SavedLog): Promise<void>;
  clear(): Promise<void>;
}

export interface Loaded {
  /** The saved entries as they are; the engine checks each one and skips the bad ones. */
  events: unknown[];
  /** True when a saved log was dropped because it was written for another catalog. */
  catalogChanged: boolean;
}

/**
 * Read what IndexedDB holds. Nothing saved is a new visitor. A log saved for
 * another catalog is dropped, and so is a bare list (from before logs carried
 * the catalog), because nobody can tell which books its indexes meant.
 */
export function readLog(raw: unknown, catalog: string): Loaded {
  if (raw === undefined || raw === null) return { events: [], catalogChanged: false };
  if (Array.isArray(raw)) return { events: [], catalogChanged: true };
  const saved = raw as Partial<SavedLog>;
  if (typeof raw !== "object" || typeof saved.catalog !== "string") return { events: [], catalogChanged: false };
  if (saved.catalog !== catalog) return { events: [], catalogChanged: true };
  return { events: Array.isArray(saved.events) ? saved.events : [], catalogChanged: false };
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
  let events: unknown[] = [];
  let catalog = "";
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
    const snapshot: SavedLog = { catalog, events: events.slice() };
    chain = chain.then(() => storage.write(snapshot)).then(
      () => moveTo("saving"),
      () => moveTo("write_failed"),
    );
  }

  return {
    /**
     * Read the saved log for the catalog with this fingerprint. A storage error
     * is thrown to the caller, and the log stops writing.
     */
    async load(fingerprint: string): Promise<Loaded> {
      catalog = fingerprint;
      let loaded: Loaded;
      try {
        loaded = readLog(await storage.read(), fingerprint);
      } catch (err) {
        events = [];
        moveTo("blocked");
        throw err;
      }
      moveTo("saving");
      events = loaded.events.slice();
      // Save the empty log at once, so the old one is gone and the visitor is told only once.
      if (loaded.catalogChanged) enqueue();
      return { events: events.slice(), catalogChanged: loaded.catalogChanged };
    },
    /**
     * Add an event that the engine accepted. Returns true when the log is past
     * the cap: then ask the engine to compact and pass its log to `replace`.
     */
    append(event: SessionEvent): boolean {
      events.push(event);
      enqueue();
      return events.length > cap;
    },
    /** Swap the log for the engine's compact log. */
    replace(next: SessionEvent[]) {
      events = next.slice();
      enqueue();
    },
    /** Forget the saved log ("Reset saved session"). Waits for queued writes first. */
    async reset() {
      events = [];
      await chain;
      await storage.clear();
      moveTo("saving");
    },
    /** Resolves when every queued write has finished. */
    flush: () => chain,
    size: () => events.length,
    status: () => status,
  };
}
