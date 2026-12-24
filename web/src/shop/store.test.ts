import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Event } from "../engine/types";

/** What all tabs share: the storage of the browser. */
const disk = vi.hoisted(() => ({ value: undefined as { rev: string; text: string } | undefined, full: false, closed: false }));
/** A small engine in place of the real one. Its shop is the list of what was added. */
const fake = vi.hoisted(() => {
  let list: string[] = [];
  const log: string[] = [];
  const view = () => ({ cart: { count: list.length, notices: [] }, list: [...list], saved: [], compare: [] });
  return {
    log,
    reset() { list = []; log.length = 0; },
    broken: false,
    client: {
      shop: async () => { if (fake.broken) throw new Error("The store did not load completely."); return view(); },
      load: async (text: string) => { log.push(`load ${text}`); list = JSON.parse(text || "[]") as string[]; return view(); },
      apply: async (event: { sku: string }) => {
        log.push(`apply ${event.sku}`);
        if (event.sku === "gone") throw new Error("This product is not in the store.");
        list.push(event.sku);
        return view();
      },
      save: async () => { log.push("save"); return JSON.stringify(list); },
    },
  };
});

vi.mock("../engine/client", () => ({ createClient: () => fake.client }));
vi.mock("idb-keyval", () => ({
  get: async () => { if (disk.closed) throw new Error("UnknownError"); return disk.value; },
  set: async (_key: string, value: { rev: string; text: string }) => { if (disk.full) throw new Error("QuotaExceededError"); disk.value = value; },
  clear: async (...store: unknown[]) => { if (store.length) throw new TypeError("customStore is not a function"); disk.value = undefined; },
}));

const channels: Channel[] = [];
class Channel {
  heard: ((event: { data: unknown }) => void)[] = [];
  sent: unknown[] = [];
  constructor() { channels.push(this); }
  addEventListener(_type: string, listener: (event: { data: unknown }) => void) { this.heard.push(listener); }
  postMessage(data: unknown) { this.sent.push(data); }
  close() { this.heard = []; }
  /** A message from another tab. */
  receive(data: unknown) { for (const listener of this.heard) listener({ data }); }
}

let store: typeof import("./store");
const add = (sku: string): Event => ({ type: "add", sku, qty: 1 });
const list = () => (store.shop.value as unknown as { list: string[] }).list;
const written = () => JSON.parse(disk.value!.text) as string[];
/** Another tab saved this. */
const other = (items: string[]) => { disk.value = { rev: `other ${items.join()}`, text: JSON.stringify(items) }; };

beforeEach(async () => {
  disk.value = undefined;
  disk.full = false;
  disk.closed = false;
  channels.length = 0;
  fake.reset();
  fake.broken = false;
  let last: Promise<unknown> = Promise.resolve();
  const request = (_name: string, work: (lock: object) => Promise<unknown>) => { const run = last.then(() => work({})); last = run.catch(() => undefined); return run; };
  Object.defineProperty(navigator, "locks", { configurable: true, value: { request } });
  vi.stubGlobal("BroadcastChannel", Channel);
  vi.stubGlobal("earlyEngine", { terminate: () => undefined });
  vi.resetModules();
  store = await import("./store");
});

describe("the shop state", () => {
  it("starts the engine one time, with what was saved", async () => {
    other(["a"]);
    const [one, two] = await Promise.all([store.engine(), store.engine()]);
    expect(one).toBe(two);
    expect(fake.log).toEqual(['load ["a"]']);
    expect(list()).toEqual(["a"]);
  });
  it("starts a new engine after a start that failed", async () => {
    const workers: unknown[] = [];
    vi.stubGlobal("Worker", class { constructor() { workers.push(this); } });
    fake.broken = true;
    await expect(store.engine()).rejects.toThrow("The store did not load completely.");
    fake.broken = false;
    await store.engine();
    expect([workers.length, channels[0]!.heard.length, list()]).toEqual([1, 0, []]);
  });
  it("saves one change before it starts the next", async () => {
    await Promise.all([store.apply(add("a")), store.apply(add("b"))]);
    expect(fake.log).toEqual(["apply a", "save", "apply b", "save"]);
    expect(written()).toEqual(["a", "b"]);
  });
  it("reads the change of another tab before its own change", async () => {
    await store.apply(add("a"));
    other(["a", "x"]);
    await store.apply(add("b"));
    expect(written()).toEqual(["a", "x", "b"]);
  });
  it("reads the change of another tab when that tab says so, and tells others about its own", async () => {
    await store.apply(add("a"));
    expect(channels[0]!.sent).toEqual([disk.value!.rev]);
    other(["a", "x"]);
    channels[0]!.receive(disk.value!.rev);
    await vi.waitFor(() => expect(list()).toEqual(["a", "x"]));
  });
  it("keeps the shop and saves nothing when the engine refuses a change", async () => {
    await store.apply(add("a"));
    const before = disk.value;
    await expect(store.apply(add("gone"))).rejects.toThrow("This product is not in the store.");
    expect([list(), disk.value]).toEqual([["a"], before]);
    await store.apply(add("b"));
    expect(written()).toEqual(["a", "b"]);
  });
  it("still works when the browser refuses to save", async () => {
    disk.full = true;
    await store.apply(add("a"));
    await store.apply(add("b"));
    expect(list()).toEqual(["a", "b"]);
  });
  it("keeps each change when the browser stops saving and older data is there", async () => {
    other(["old"]);
    await store.engine();
    disk.full = true;
    await store.apply(add("a"));
    await store.apply(add("b"));
    expect(list()).toEqual(["old", "a", "b"]);
  });
  it("writes nothing over older data that it cannot read", async () => {
    other(["old"]);
    disk.closed = true;
    await store.apply(add("a"));
    expect([list(), written()]).toEqual([["a"], ["old"]]);
  });
  it("does not bring back data that another tab deleted", async () => {
    await store.apply(add("a"));
    disk.value = undefined;
    channels[0]!.receive("forget");
    await store.apply(add("b"));
    expect(written()).toEqual(["b"]);
  });
  it("deletes all data, tells the other tabs and goes to the home page", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    localStorage.setItem("yardstick:units", '"in"');
    await store.apply(add("a"));
    await store.forgetAll();
    expect([disk.value, localStorage.length, channels[0]!.sent.at(-1), assign.mock.calls]).toEqual([undefined, 0, "forget", [["/"]]]);
    vi.unstubAllGlobals();
  });
});
