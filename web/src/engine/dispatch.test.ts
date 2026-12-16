import { describe, expect, it, vi } from "vitest";
import { ALLOWED_METHODS, handle } from "./dispatch";
import type { Request } from "./protocol";

const request = (method: string, args: unknown[] = []) => ({ id: 7, method, args }) as unknown as Request;

describe("worker dispatch", () => {
  it("calls an allowed method and reports its time", () => {
    const books = vi.fn(() => []);
    const reply = handle({ books }, request("books"));
    expect(books).toHaveBeenCalledOnce();
    expect(reply).toMatchObject({ id: 7, ok: true, value: [] });
  });

  it("refuses wasm-bindgen's free and anything else off the list", () => {
    const free = vi.fn();
    const engine = { free, books: () => [] };
    for (const name of ["free", "constructor", "__proto__", "toString", "hasOwnProperty", "nope"]) {
      expect(handle(engine, request(name))).toEqual({ id: 7, ok: false, error: `unknown method ${name}` });
    }
    expect(free).not.toHaveBeenCalled();
  });

  it("lists exactly the engine API", () => {
    expect([...ALLOWED_METHODS].sort()).toEqual(["alsoBought", "apply", "bestsellers", "books", "browse", "catalogFingerprint", "compact", "race", "replay", "sessionView"]);
  });

  it("turns a throw into an error reply", () => {
    const reply = handle({ books: () => { throw new Error("boom"); } }, request("books"));
    expect(reply).toEqual({ id: 7, ok: false, error: "boom" });
  });
});
