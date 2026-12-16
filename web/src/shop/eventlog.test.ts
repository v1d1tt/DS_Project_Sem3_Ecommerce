import { describe, expect, it, vi } from "vitest";
import { compact, createEventLog, readEvents, type LogStorage } from "./eventlog";
import type { SessionEvent } from "../engine/protocol";

const view = (n: number): SessionEvent => ({ type: "viewed", v: 1, book: n });

/** A fake IndexedDB: writes finish out of order unless the queue holds them back. */
function fakeStorage(delays: number[] = []) {
  const writes: SessionEvent[][] = [];
  const finished: number[] = [];
  let saved: unknown = [];
  let started = 0;
  const storage: LogStorage = {
    read: async () => saved,
    write: (events) =>
      new Promise((resolve) => {
        const n = started++;
        setTimeout(() => {
          writes.push(events);
          finished.push(n);
          saved = events;
          resolve();
        }, delays[n] ?? 0);
      }),
  };
  return { storage, writes, finished, saved: () => saved };
}

describe("event log write queue", () => {
  it("keeps two quick events: the last write holds both", async () => {
    vi.useFakeTimers();
    // The first write is slow. Without a queue it would finish last and overwrite the newer one.
    const fake = fakeStorage([50, 0]);
    const log = createEventLog(fake.storage);
    await log.load();
    log.append(view(1), { cart: [], recent: [1], order_events: [] });
    log.append(view(2), { cart: [], recent: [2, 1], order_events: [] });
    await vi.advanceTimersByTimeAsync(100);
    await log.flush();
    expect(fake.finished).toEqual([0, 1]);
    expect(fake.saved()).toEqual([view(1), view(2)]);
    vi.useRealTimers();
  });

  it("loads what was saved and appends after it", async () => {
    const fake = fakeStorage();
    const log = createEventLog(fake.storage);
    fake.storage.write([view(7)]);
    await new Promise((r) => setTimeout(r, 5));
    expect(await log.load()).toEqual([view(7)]);
    log.append(view(8), { cart: [], recent: [], order_events: [] });
    await log.flush();
    expect(fake.saved()).toEqual([view(7), view(8)]);
  });

  it("a failed write is reported, the next write still happens and clears it", async () => {
    let calls = 0;
    const onStatus = vi.fn();
    const saved: SessionEvent[][] = [];
    const log = createEventLog(
      {
        read: async () => [],
        write: async (e) => {
          if (calls++ === 0) throw new Error("quota");
          saved.push(e);
        },
      },
      onStatus,
    );
    log.append(view(1), { cart: [], recent: [], order_events: [] });
    log.append(view(2), { cart: [], recent: [], order_events: [] });
    await log.flush();
    expect(onStatus.mock.calls).toEqual([["write_failed"], ["saving"]]);
    expect(log.status()).toBe("saving");
    expect(saved).toEqual([[view(1), view(2)]]);
  });

  it("never writes over a log it could not read", async () => {
    const write = vi.fn(async () => {});
    const onStatus = vi.fn();
    const log = createEventLog({ read: async () => Promise.reject(new Error("blocked")), write }, onStatus);
    await expect(log.load()).rejects.toThrow("blocked");
    log.append(view(1), { cart: [], recent: [1], order_events: [] });
    await log.flush();
    expect(write).not.toHaveBeenCalled();
    expect(log.status()).toBe("blocked");
    expect(onStatus.mock.calls).toEqual([["blocked"]]);
  });

  it("treats a missing or damaged log as empty", async () => {
    expect(readEvents(undefined)).toEqual([]);
    expect(readEvents("nope")).toEqual([]);
    expect(readEvents([view(1), null, 4, { type: "undo", v: 1 }])).toEqual([view(1), { type: "undo", v: 1 }]);
  });
});

describe("compaction", () => {
  const state = {
    recent: [5, 4, 3], // newest first
    order_events: [] as SessionEvent[],
    cart: [
      { book: 9, qty: 2, unit_cents: 999, line_cents: 1998 },
      { book: 2, qty: 1, unit_cents: 1999, line_cents: 1999 },
    ],
  };

  it("rebuilds the cart lines in order and the shelf with the newest last", () => {
    expect(compact(state)).toEqual([
      view(3),
      view(4),
      view(5),
      { type: "cart_add", v: 1, book: 9, qty: 2 },
      { type: "cart_add", v: 1, book: 2, qty: 1 },
    ]);
  });

  it("keeps the orders between the shelf and the cart, in the engine's order", () => {
    const orders: SessionEvent[] = [
      { type: "cart_add", v: 1, book: 1, qty: 2 },
      { type: "checkout", v: 1, express: true },
      { type: "simulate", v: 1, seed: 7, count: 3 },
      { type: "serve", v: 1 },
      { type: "unserve", v: 1 },
    ];
    expect(compact({ ...state, order_events: orders })).toEqual([
      view(3),
      view(4),
      view(5),
      ...orders,
      { type: "cart_add", v: 1, book: 9, qty: 2 },
      { type: "cart_add", v: 1, book: 2, qty: 1 },
    ]);
  });

  it("replaces the log when it grows past the cap", async () => {
    const fake = fakeStorage();
    const log = createEventLog(fake.storage, () => {}, 6);
    for (let i = 0; i < 6; i++) log.append(view(i), state);
    expect(log.size()).toBe(6);
    log.append(view(6), state); // the seventh event goes over the cap
    await log.flush();
    expect(log.size()).toBe(5);
    expect(fake.saved()).toEqual(compact(state));
    log.append(view(7), state);
    await log.flush();
    expect(fake.saved()).toEqual([...compact(state), view(7)]);
  });
});
