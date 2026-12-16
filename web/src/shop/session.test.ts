import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionEvent, SessionView } from "../engine/protocol";

// The engine and IndexedDB are faked; each test loads a fresh copy of the session module.
const h = vi.hoisted(() => ({ call: vi.fn(), get: vi.fn(), set: vi.fn() }));
vi.mock("../engine/client", () => ({ engine: () => ({ call: h.call }) }));
vi.mock("idb-keyval", () => ({ get: h.get, set: h.set }));

const viewed: SessionEvent = { type: "viewed", v: 1, book: 3 };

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
    order_events: [],
    trace: { structure: "lru", operation: "touch", steps: Array.from({ length: steps }, (_, i) => ({ node: i, action: "visit", label: "" })) },
    diagram: { kind: "stacks", done: [], undone: [], moved_to: null, dropped: 0 },
  };
}

/** The engine answers replay with an empty view and every apply with one step. */
function healthyEngine() {
  h.call.mockImplementation(async (method: string) => {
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
});

describe("session", () => {
  it("dispatch reports a failed start instead of throwing", async () => {
    h.get.mockResolvedValue([]);
    h.call.mockRejectedValue(new Error("engine did not answer replay in 10000 ms"));
    const s = await fresh();
    await expect(s.dispatch(viewed)).resolves.toBe(false);
    expect(s.error.value).toBe("engine did not answer replay in 10000 ms");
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
    h.get.mockResolvedValue([]);
    h.set.mockRejectedValueOnce(new Error("quota")).mockResolvedValue(undefined);
    healthyEngine();
    const s = await fresh();
    await s.dispatch(viewed);
    await s.flushLog();
    expect(s.saveStatus.value).toBe("write_failed");
    await s.dispatch(viewed);
    await s.flushLog();
    expect(s.saveStatus.value).toBe("saving");
    expect(h.set).toHaveBeenLastCalledWith(expect.any(String), [viewed, viewed]);
  });
});
