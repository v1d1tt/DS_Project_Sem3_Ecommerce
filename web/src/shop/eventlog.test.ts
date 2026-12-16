import { describe, expect, it, vi } from "vitest";
import { createEventLog, readLog, type LogStorage, type SavedLog } from "./eventlog";
import type { SessionEvent } from "../engine/protocol";

const view = (n: number): SessionEvent => ({ type: "viewed", v: 1, book: n });
const CATALOG = "00c0ffee00c0ffee";
const saved = (events: unknown[], catalog = CATALOG): SavedLog => ({ catalog, events });

/** A fake IndexedDB: writes finish out of order unless the queue holds them back. */
function fakeStorage(delays: number[] = [], initial: unknown = undefined) {
  const writes: SavedLog[] = [];
  const finished: number[] = [];
  let stored: unknown = initial;
  let started = 0;
  const storage: LogStorage = {
    read: async () => stored,
    write: (log) =>
      new Promise((resolve) => {
        const n = started++;
        setTimeout(() => {
          writes.push(log);
          finished.push(n);
          stored = log;
          resolve();
        }, delays[n] ?? 0);
      }),
    clear: async () => {
      stored = undefined;
    },
  };
  return { storage, writes, finished, stored: () => stored };
}

describe("event log write queue", () => {
  it("keeps two quick events: the last write holds both", async () => {
    vi.useFakeTimers();
    // The first write is slow. Without a queue it would finish last and overwrite the newer one.
    const fake = fakeStorage([50, 0]);
    const log = createEventLog(fake.storage);
    await log.load(CATALOG);
    log.append(view(1));
    log.append(view(2));
    await vi.advanceTimersByTimeAsync(100);
    await log.flush();
    expect(fake.finished).toEqual([0, 1]);
    expect(fake.stored()).toEqual(saved([view(1), view(2)]));
    vi.useRealTimers();
  });

  it("loads what was saved and appends after it", async () => {
    const fake = fakeStorage([], saved([view(7)]));
    const log = createEventLog(fake.storage);
    expect(await log.load(CATALOG)).toEqual({ events: [view(7)], catalogChanged: false });
    log.append(view(8));
    await log.flush();
    expect(fake.stored()).toEqual(saved([view(7), view(8)]));
  });

  it("a failed write is reported, the next write still happens and clears it", async () => {
    let calls = 0;
    const onStatus = vi.fn();
    const writes: SavedLog[] = [];
    const log = createEventLog(
      {
        read: async () => undefined,
        write: async (log) => {
          if (calls++ === 0) throw new Error("quota");
          writes.push(log);
        },
        clear: async () => {},
      },
      onStatus,
    );
    await log.load(CATALOG);
    log.append(view(1));
    log.append(view(2));
    await log.flush();
    expect(onStatus.mock.calls).toEqual([["write_failed"], ["saving"]]);
    expect(log.status()).toBe("saving");
    expect(writes).toEqual([saved([view(1), view(2)])]);
  });

  it("never writes over a log it could not read", async () => {
    const write = vi.fn(async () => {});
    const onStatus = vi.fn();
    const log = createEventLog({ read: async () => Promise.reject(new Error("blocked")), write, clear: async () => {} }, onStatus);
    await expect(log.load(CATALOG)).rejects.toThrow("blocked");
    log.append(view(1));
    await log.flush();
    expect(write).not.toHaveBeenCalled();
    expect(log.status()).toBe("blocked");
    expect(onStatus.mock.calls).toEqual([["blocked"]]);
  });
});

describe("reading a saved log", () => {
  it("passes every saved entry to the engine, damaged ones too, so the engine can count them", () => {
    const damaged = [view(1), null, 4, { type: "foo" }, { type: "cart_add", v: 1, book: -1, qty: 1.5 }];
    expect(readLog(saved(damaged), CATALOG)).toEqual({ events: damaged, catalogChanged: false });
  });

  it("treats nothing saved, or a record that is not a log, as a new visitor", () => {
    expect(readLog(undefined, CATALOG)).toEqual({ events: [], catalogChanged: false });
    expect(readLog("nope", CATALOG)).toEqual({ events: [], catalogChanged: false });
    expect(readLog({ events: [view(1)] }, CATALOG)).toEqual({ events: [], catalogChanged: false });
    expect(readLog(saved("nope" as unknown as unknown[]), CATALOG)).toEqual({ events: [], catalogChanged: false });
  });

  it("drops a log saved for another catalog, or saved before logs named their catalog", () => {
    expect(readLog(saved([view(1)], "ffffffffffffffff"), CATALOG)).toEqual({ events: [], catalogChanged: true });
    expect(readLog([view(1)], CATALOG)).toEqual({ events: [], catalogChanged: true });
  });

  it("saves the empty log at once when the catalog changed, so the visitor is told only once", async () => {
    const fake = fakeStorage([], saved([view(1)], "ffffffffffffffff"));
    const log = createEventLog(fake.storage);
    expect(await log.load(CATALOG)).toEqual({ events: [], catalogChanged: true });
    await log.flush();
    expect(fake.stored()).toEqual(saved([]));
    expect(await createEventLog(fake.storage).load(CATALOG)).toEqual({ events: [], catalogChanged: false });
  });
});

describe("compaction and reset", () => {
  it("asks for compaction past the cap and saves the engine's log in its place", async () => {
    const fake = fakeStorage();
    const log = createEventLog(fake.storage, () => {}, 6);
    await log.load(CATALOG);
    for (let i = 0; i < 6; i++) expect(log.append(view(i))).toBe(false);
    expect(log.append(view(6))).toBe(true); // the seventh event goes over the cap
    const short = [view(5), view(6)];
    log.replace(short);
    await log.flush();
    expect(log.size()).toBe(2);
    expect(fake.stored()).toEqual(saved(short));
    log.append(view(7));
    await log.flush();
    expect(fake.stored()).toEqual(saved([...short, view(7)]));
  });

  it("reset forgets the saved log after the queued writes", async () => {
    const fake = fakeStorage([20]);
    const log = createEventLog(fake.storage);
    await log.load(CATALOG);
    log.append(view(1));
    await log.reset();
    expect(fake.stored()).toBeUndefined();
    expect(log.size()).toBe(0);
  });
});
