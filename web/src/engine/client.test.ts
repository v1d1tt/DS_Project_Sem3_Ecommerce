import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "./api";
import { createClient, EngineError, type Port } from "./client";

const sent: Request[] = [];
let port: Port;
const reply = (data: Response) => port.onmessage!({ data } as MessageEvent<Response>);

beforeEach(() => {
  vi.useFakeTimers();
  sent.length = 0;
  port = { postMessage: (message) => sent.push(message), onmessage: null };
});
afterEach(() => vi.useRealTimers());

describe("the engine client", () => {
  it("sends the method and its arguments, each call with its own number", () => {
    const engine = createClient(port);
    void engine.suggest("lam", null);
    void engine.shop();
    expect(sent).toEqual([{ id: 1, method: "suggest", args: ["lam", null] }, { id: 2, method: "shop", args: [] }]);
    vi.clearAllTimers();
  });
  it("gives each answer to its own call, in any order", async () => {
    const engine = createClient(port);
    const [first, second] = [engine.save(), engine.save()];
    reply({ id: 2, ok: true, value: "two" });
    reply({ id: 1, ok: true, value: "one" });
    expect(await Promise.all([first, second])).toEqual(["one", "two"]);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("turns a refusal into an EngineError with its sentence", async () => {
    const call = createClient(port).related(1);
    reply({ id: 1, ok: false, error: "This product is not in the store." });
    await expect(call).rejects.toThrow(new EngineError("This product is not in the store."));
    await expect(call).rejects.toBeInstanceOf(EngineError);
  });
  it("gives up after the time limit, and drops a reply that comes later", async () => {
    const engine = createClient(port, 1000, 5000);
    const late = "The store takes too long to answer. Try again.";
    const first = expect(engine.shop()).rejects.toThrow(late);
    await vi.advanceTimersByTimeAsync(4999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await first;
    reply({ id: 1, ok: true, value: {} });
    const next = engine.save();
    reply({ id: 2, ok: true, value: "text" });
    expect(await next).toBe("text");
    const slow = expect(engine.shop()).rejects.toThrow(late);
    await vi.advanceTimersByTimeAsync(1000);
    await slow;
  });
  it.each([
    ["onerror", "The store did not load completely. Check your connection and try again."],
    ["onmessageerror", "The store stopped. Reload the page to go on. Your cart is saved."],
  ] as const)("fails the open calls and all later ones after %s", async (event, sentence) => {
    const engine = createClient(port);
    const open = [engine.shop(), engine.save()].map((call) => expect(call).rejects.toThrow(sentence));
    (port[event] as () => void)();
    await Promise.all(open);
    await expect(engine.shop()).rejects.toThrow(sentence);
    expect(sent).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});
