// The visitor's session, shared by every page: the engine's view of the cart
// and recently viewed books, kept in step with the event log in IndexedDB.
import { del, get, set } from "idb-keyval";
import { computed, ref, shallowRef } from "vue";
import { engine } from "../engine/client";
import type { Book, SessionEvent, SessionView } from "../engine/protocol";
import { lastRun, record } from "../xray/xray";
import { createEventLog, LOG_KEY, type LogStatus } from "./eventlog";
import { useCatalog } from "./catalog";

const emptyView: SessionView = {
  cart: [],
  item_count: 0,
  subtotal_cents: 0,
  recent: [],
  can_undo: false,
  can_redo: false,
  undo_label: null,
  redo_label: null,
  waiting: [],
  served: [],
  next_order: 1,
  naive_steps: 0,
  trace: { structure: "undo stack", operation: "view", steps: [] },
  diagram: { kind: "stacks", done: [], undone: [], moved_to: null, dropped: 0 },
};

export const view = shallowRef<SessionView>(emptyView);
/**
 * How the event log stands with IndexedDB; see `LogStatus` in eventlog.ts.
 * Anything but "saving" means the shop works, but a reload may lose changes.
 */
export const saveStatus = ref<LogStatus>("saving");
/** The engine's message for the last event it refused, if any. */
export const error = ref("");
/** Why the saved session could not be loaded; the page then offers "Reset saved session". */
export const startError = ref("");
/** One sentence for the visitor about what happened to their saved session, if anything. */
export const notice = ref("");
export const itemCount = computed(() => view.value.item_count);

export const CATALOG_CHANGED = "This shop was updated since your last visit, so your saved cart and orders were cleared.";

const log = createEventLog(
  { read: () => get(LOG_KEY), write: (saved) => set(LOG_KEY, saved), clear: () => del(LOG_KEY) },
  (status) => {
    saveStatus.value = status;
  },
);

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

// The session start: null means "not started" or "failed, try again"; a promise
// means "starting" or "started". Every caller shares the same promise.
let started: Promise<void> | null = null;

/**
 * Load the log and replay it into the engine. Safe to call more than once.
 * A failure sets `startError`, and the next caller tries again.
 */
export function startSession(): Promise<void> {
  started ??= (async () => {
    try {
      // Events name books by index, so the log must belong to this catalog.
      const { value: catalog } = await engine().call("catalogFingerprint");
      let events: unknown[] = [];
      try {
        const loaded = await log.load(catalog);
        events = loaded.events;
        if (loaded.catalogChanged) notice.value = CATALOG_CHANGED;
      } catch {
        // Private mode or blocked storage: the log is now "blocked", so keep going in memory.
      }
      const { value, ms } = await engine().call("replay", events);
      view.value = value.view;
      startError.value = "";
      // The replay runs in the background on every page load; it must not replace a run the visitor just started.
      if (value.applied + value.skipped > 0 && lastRun.value === null) {
        record({
          title: `Replayed ${value.applied} ${value.applied === 1 ? "event" : "events"} from this browser's log` + (value.skipped ? ` (${value.skipped} skipped)` : ""),
          trace: value.view.trace,
          ms,
          diagram: value.view.diagram,
        });
      }
    } catch (err) {
      started = null; // let the next caller try again
      startError.value = messageOf(err);
      throw err;
    }
  })();
  return started;
}

/** Forget the saved log ("Reset saved session"). The caller reloads the page to start fresh. */
export function resetSession(): Promise<void> {
  return log.reset();
}

/** Forget the saved log and reload, so the shop starts empty. */
export async function startOver(): Promise<void> {
  await resetSession();
  window.location.reload();
}

/** How the engine's refusal starts when the order journal is full (MAX_ORDER_EVENTS in engine/src/session.rs). */
export const DESK_FULL = "the demo desk is full";

/** Ask the engine for a short log that rebuilds the session, and save that instead. */
async function compactLog() {
  try {
    const { value } = await engine().call("compact");
    log.replace(value.events);
    view.value = value.view;
  } catch {
    // The long log is still saved; the next event tries again.
  }
}

function describe(event: SessionEvent, books: Book[] | null): string {
  const title = "book" in event ? (books?.[event.book]?.title ?? `book ${event.book}`) : "";
  switch (event.type) {
    case "viewed": return `Viewed “${title}”`;
    case "cart_add": return `Added ${event.qty} × “${title}”`;
    case "cart_set_qty": return `Set “${title}” to ${event.qty}`;
    case "cart_remove": return `Removed “${title}”`;
    case "undo": return "Undid the last cart change";
    case "redo": return "Redid the last cart change";
    case "checkout": return `Placed a demo order (${event.express ? "express" : "standard"})`;
    case "serve": return "Served the next order";
    case "unserve": return "Put the last served order back";
    case "simulate": return `Added ${event.count} simulated ${event.count === 1 ? "shopper" : "shoppers"}`;
  }
}

/**
 * Send one event to the engine; if it accepts, publish the new state and log the event.
 * Never throws: a failed start or a refused event sets `error` and returns false.
 */
export async function dispatch(event: SessionEvent): Promise<boolean> {
  try {
    await startSession();
    const { value, ms } = await engine().call("apply", event);
    view.value = value;
    error.value = "";
    // An empty trace means the engine changed nothing (such as undo with nothing to undo): no need to log it.
    if (value.trace.steps.length > 0) {
      const desk = value.diagram.kind === "heap";
      record({
        title: describe(event, useCatalog().books.value),
        trace: value.trace,
        ms,
        diagram: value.diagram,
        ...(desk ? { naiveSteps: value.naive_steps, naiveLabel: "list" } : {}),
      });
      if (log.append(event)) await compactLog();
    }
    return true;
  } catch (err) {
    error.value = messageOf(err);
    return false;
  }
}

/** Resolves when every event so far is written to IndexedDB (used by tests). */
export const flushLog = () => log.flush();
