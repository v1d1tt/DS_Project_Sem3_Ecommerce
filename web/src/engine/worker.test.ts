import { expect, it, vi } from "vitest";
import type { Response } from "./api";

const engine = vi.hoisted(() => ({ shop: vi.fn(), save: vi.fn() }));
vi.mock("./pkg/engine.js", () => ({ default: async () => undefined, Engine: class { shop = engine.shop; save = engine.save; } }));
vi.mock("../generated/catalog.json?url", () => ({ default: "/catalog.json" }));

it("explains a refusal, and after a fault says each time that the store stopped", async () => {
  const replies: Response[] = [];
  vi.stubGlobal("fetch", async () => new globalThis.Response("{}"));
  vi.stubGlobal("postMessage", (reply: Response) => replies.push(reply));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await import("./worker");
  const ask = (id: number, method: string) => self.onmessage!.call(window, { data: { id, method, args: [] } } as MessageEvent);
  // The engine throws text for a refusal, and wasm-bindgen a plain Error for each call after a fault.
  engine.shop.mockImplementationOnce(() => { throw "This size is sold out."; });
  await ask(1, "shop");
  engine.shop.mockImplementationOnce(() => { throw new WebAssembly.RuntimeError("unreachable"); });
  await ask(2, "shop");
  engine.save.mockImplementationOnce(() => { throw new Error("recursive use of an object detected"); });
  await ask(3, "save");
  const stop = "Something went wrong. Reload the page to continue. Your cart is saved.";
  expect(replies.map((r) => !r.ok && r.error)).toEqual(["This size is sold out.", stop, stop]);
});
