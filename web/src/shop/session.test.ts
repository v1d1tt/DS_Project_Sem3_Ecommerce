import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionEvent, SessionView } from "../engine/protocol";

// The engine and IndexedDB are faked; each test loads a fresh copy of the session module.
const h = vi.hoisted(() => ({ call: vi.fn(), get: vi.fn(), set: vi.fn(), del: vi.fn() }));
vi.mock("../engine/client", () => ({ engine: () => ({ call: h.call }) }));
vi.mock("idb-keyval", () => ({ get: h.get, set: h.set, del: h.del }));

const viewed: SessionEvent = { type: "viewed", v: 1, book: 3 };
const CATALOG = "00c0ffee00c0ffee";

function sessionView(steps: number): SessionView {
  return {
    cart: [],
    item_count: 0,
    subtotal_cents: 0,
    recent: [3],
    can_undo: false,
    can_redo: false,
    undo_label: null,
    redo_label: null,
    waiting: [],
    served: [],
    next_order: 1,
    naive_steps: 0,
    trace: { structure: "lru", operation: "touch", steps: Array.from({ length: steps }, (_, i) => ({ node: i, action: "visit", label: "" })) },
    diagram: { kind: "stacks", done: [], undone: [], moved_to: null, dropped: 0 },
  };
}

/** The engine answers replay with an empty view and every apply with one step. */
function healthyEngine(extra: (method: string, args: unknown[]) => unknown = () => undefined) {
  h.call.mockImplementation(async (method: string, ...args: unknown[]) => {
    const special = extra(method, args);
    if (special !== undefined) return special;
    if (method === "catalogFingerprint") return { value: CATALOG, ms: 0 };
    if (method === "replay") return { value: { applied: 0, skipped: 0, view: sessionView(0) }, ms: 0 };
    if (method === "apply") return { value: sessionView(1), ms: 0 };
    if (method === "books") return { value: [], ms: 0 };
    throw new Error(`unexpected ${method}`);
  });
}

async function fresh() {
  vi.resetModules();
  return import("./session");
}

beforeEach(() => {
  h.call.mockReset();
  h.get.mockReset();
  h.set.mockReset();
  h.del.mockReset();
});

describe("session", () => {
  it("dispatch reports a failed start instead of throwing", async () => {
    h.get.mockResolvedValue(undefined);
    h.call.mockRejectedValue(new Error("engine did not answer catalogFingerprint in 10000 ms"));
    const s = await fresh();
    await expect(s.dispatch(viewed)).resolves.toBe(false);
    expect(s.error.value).toBe("engine did not answer catalogFingerprint in 10000 ms");
  });

  it("never writes over a log it could not read", async () => {
    h.get.mockRejectedValue(new Error("blocked"));
    healthyEngine();
    const s = await fresh();
    await expect(s.dispatch(viewed)).resolves.toBe(true);
    await s.flushLog();
    expect(h.set).not.toHaveBeenCalled();
    expect(s.saveStatus.value).toBe("blocked");
  });

  it("the not-saved note goes away when a later write works", async () => {
    h.get.mockResolvedValue(undefined);
    h.set.mockRejectedValueOnce(new Error("quota")).mockResolvedValue(undefined);
    healthyEngine();
    const s = await fresh();
    await s.dispatch(viewed);
    await s.flushLog();
    expect(s.saveStatus.value).toBe("write_failed");
    await s.dispatch(viewed);
    await s.flushLog();
    expect(s.saveStatus.value).toBe("saving");
    expect(h.set).toHaveBeenLastCalledWith(expect.any(String), { catalog: CATALOG, events: [viewed, viewed] });
  });

  it("hands the saved entries to the engine as they are, damaged ones too", async () => {
    const damaged = [viewed, null, { type: "foo" }];
    h.get.mockResolvedValue({ catalog: CATALOG, events: damaged });
    healthyEngine();
    const s = await fresh();
    await s.startSession();
    expect(h.call).toHaveBeenCalledWith("replay", damaged);
  });

  it("a failed replay is shown with a reset, and the reset forgets the saved log", async () => {
    h.get.mockResolvedValue({ catalog: CATALOG, events: [viewed] });
    healthyEngine((method) => (method === "replay" ? Promise.reject(new Error("the saved log has 5001 events; the most is 5000")) : undefined));
    const s = await fresh();
    await expect(s.startSession()).rejects.toThrow("5001");
    expect(s.startError.value).toBe("the saved log has 5001 events; the most is 5000");
    await s.resetSession();
    expect(h.del).toHaveBeenCalledTimes(1);
    expect(h.set).not.toHaveBeenCalled();
  });

  it("starts fresh and says so in one sentence when the catalog changed", async () => {
    h.get.mockResolvedValue({ catalog: "ffffffffffffffff", events: [{ type: "cart_add", v: 1, book: 4, qty: 1 }] });
    healthyEngine();
    const s = await fresh();
    await s.startSession();
    expect(h.call).toHaveBeenCalledWith("replay", []);
    expect(s.notice.value).toBe(s.CATALOG_CHANGED);
    await s.flushLog();
    expect(h.set).toHaveBeenCalledWith(expect.any(String), { catalog: CATALOG, events: [] });
  });

  it("past the cap, saves the engine's compact log and shows the view after it", async () => {
    const long = Array.from({ length: 2000 }, () => viewed);
    const short: SessionEvent[] = [viewed];
    const after = { ...sessionView(0), recent: [9] };
    h.get.mockResolvedValue({ catalog: CATALOG, events: long });
    healthyEngine((method) => (method === "compact" ? { value: { events: short, view: after }, ms: 0 } : undefined));
    const s = await fresh();
    await s.dispatch(viewed);
    await s.flushLog();
    expect(h.call).toHaveBeenCalledWith("compact");
    expect(h.set).toHaveBeenLastCalledWith(expect.any(String), { catalog: CATALOG, events: short });
    expect(s.view.value).toEqual(after);
  });
});
