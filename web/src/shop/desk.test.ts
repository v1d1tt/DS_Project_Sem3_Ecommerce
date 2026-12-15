import { describe, expect, it } from "vitest";
import { MAX_SHOPPERS, newSeed, parseCount } from "./desk";

describe("parseCount", () => {
  it("accepts whole numbers from 1 to 20", () => {
    expect(parseCount("1")).toEqual({ ok: true, count: 1 });
    expect(parseCount(" 5 ")).toEqual({ ok: true, count: 5 });
    expect(parseCount(String(MAX_SHOPPERS))).toEqual({ ok: true, count: 20 });
  });

  it("refuses the rest with a message", () => {
    for (const text of ["0", "21", "999", "-3", "2.5", "", "  ", "abc", "1e1", "NaN", "Infinity"]) {
      const r = parseCount(text);
      expect(r.ok, text).toBe(false);
      if (!r.ok) expect(r.message).toBe("Use a whole number from 1 to 20.");
    }
  });
});

describe("newSeed", () => {
  it("is a whole number that fits in u32", () => {
    for (let i = 0; i < 100; i++) {
      const s = newSeed();
      expect(Number.isInteger(s) && s >= 0 && s <= 0xffffffff).toBe(true);
    }
  });
});
