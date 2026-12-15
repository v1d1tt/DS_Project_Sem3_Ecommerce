// The visitor's session, shared by every page: the engine's view of the cart
// and recently viewed books, kept in step with the event log in IndexedDB.
import { get, set } from "idb-keyval";
import { computed, ref, shallowRef } from "vue";
import { engine } from "../engine/client";
import type { Book, SessionEvent, SessionView } from "../engine/protocol";
import { record } from "../xray/xray";
import { createEventLog, LOG_KEY } from "./eventlog";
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
  order_events: [],
  trace: { structure: "undo stack", operation: "view", steps: [] },
  diagram: { kind: "stacks", done: [], undone: [], moved_to: null, dropped: 0 },
};

export const view = shallowRef<SessionView>(emptyView);
/** True when IndexedDB is not available: the shop works, but nothing is kept after a reload. */
export const memoryOnly = ref(false);
/** The engine's message for the last event it refused, if any. */
export const error = ref("");
export const itemCount = computed(() => view.value.item_count);

const log = createEventLog(
  { read: () => get(LOG_KEY), write: (events) => set(LOG_KEY, events) },
  () => {
    memoryOnly.value = true;
  },
);

let started: Promise<void> | null = null;

/** Load the log and replay it into the engine. Safe to call more than once. */
export function startSession(): Promise<void> {
  started ??= (async () => {
    let events: SessionEvent[] = [];
    try {
      events = await log.load();
    } catch {
      memoryOnly.value = true; // private mode or blocked storage: keep going in memory
    }
    try {
      const { value, ms } = await engine().call("replay", events);
      view.value = value.view;
      if (value.applied + value.skipped > 0) {
        record({
          title: `Replayed ${value.applied} ${value.applied === 1 ? "event" : "events"} from this browser's log` + (value.skipped ? ` (${value.skipped} skipped)` : ""),
          trace: value.view.trace,
          ms,
          diagram: value.view.diagram,
        });
      }
    } catch (err) {
      started = null; // let the next caller try again
      throw err;
    }
  })();
  return started;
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

/** Send one event to the engine; if it accepts, publish the new state and log the event. */
export async function dispatch(event: SessionEvent): Promise<boolean> {
  await startSession();
  try {
    const { value, ms } = await engine().call("apply", event);
    view.value = value;
    error.value = "";
    // An empty trace means the engine changed nothing (such as undo with nothing to undo): no need to log it.
    if (value.trace.steps.length > 0) {
      log.append(event, value);
      const desk = value.diagram.kind === "heap";
      record({
        title: describe(event, useCatalog().books.value),
        trace: value.trace,
        ms,
        diagram: value.diagram,
        ...(desk ? { naiveSteps: value.naive_steps, naiveLabel: "list" } : {}),
      });
    }
    return true;
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
    return false;
  }
}

/** Resolves when every event so far is written to IndexedDB (used by tests). */
export const flushLog = () => log.flush();
