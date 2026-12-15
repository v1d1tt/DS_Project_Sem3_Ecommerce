import { describe, expect, it } from "vitest";
import { buildQuery, dollarsToCents, normalizeRange, ordinal, rankText, readDollars, readSort, runTitle } from "./browse";

const result = (books: number, cheapest: number, dearest: number, inRange: number) => ({
  books: Array.from({ length: books }, (_, i) => i),
  cheapest_rank: cheapest,
  dearest_rank: dearest,
  in_range: inRange,
});

describe("reading the URL", () => {
  it("falls back for an unknown sort and for anything that is not a plain number", () => {
    expect(readSort("evil")).toBe("relevance");
    expect(readSort(["price_asc"])).toBe("relevance");
    expect(readSort("price_desc")).toBe("price_desc");
    expect(readDollars("-5")).toBeNull();
    expect(readDollars("abc")).toBeNull();
    expect(readDollars("1e3")).toBeNull();
    expect(readDollars("999999")).toBeNull();
    expect(readDollars("15")).toBe(15);
  });
});

describe("normalizeRange", () => {
  it("clamps to the shop, swaps a reversed range and drops ends on the bound", () => {
    expect(normalizeRange(9, 25, 6, 59)).toEqual({ min: 9, max: 25 });
    expect(normalizeRange(25, 9, 6, 59)).toEqual({ min: 9, max: 25 });
    expect(normalizeRange(0, 99999, 6, 59)).toEqual({ min: null, max: null });
    expect(normalizeRange(null, 30, 6, 59)).toEqual({ min: null, max: 30 });
    expect(normalizeRange(70, 80, 6, 59)).toEqual({ min: 59, max: null });
  });

  it("counts the whole top dollar", () => {
    expect(dollarsToCents(9, 25)).toEqual([900, 2599]);
  });
});

describe("the URL query", () => {
  it("keeps only what differs from the defaults", () => {
    expect(buildQuery("", "relevance", null, null)).toEqual({});
    expect(buildQuery("saga", "price_asc", 9, null)).toEqual({ q: "saga", sort: "price_asc", min: "9" });
  });
});

describe("the rank text", () => {
  it("says where the range sits in the whole shop", () => {
    expect(rankText(result(63, 41, 103, 63), 200)).toBe("63 books, the 41st to 103rd cheapest in the shop");
  });
  it("says 'within' when a search narrows the range further", () => {
    expect(rankText(result(12, 41, 103, 63), 200)).toBe("12 books, within the 41st to 103rd cheapest in the shop");
  });
  it("handles one book, an empty range and the whole shop", () => {
    expect(rankText(result(1, 7, 7, 1), 200)).toBe("1 book, the 7th cheapest in the shop");
    expect(rankText(result(0, 5, 4, 0), 200)).toBe("no book in the shop costs this much");
    expect(rankText(result(200, 1, 200, 200), 200)).toBe("200 books");
  });
  it("writes ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111, 112].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st", "111th", "112th"]);
  });
});

describe("the X-ray title", () => {
  it("names the work in plain words", () => {
    expect(runTitle("price_asc", 63, "$9–$25", false)).toBe("Sorted 63 books by price");
    expect(runTitle("price_desc", 1, "$9–$25", true)).toBe("Sorted 1 book by price, $9–$25");
    expect(runTitle("relevance", 12, "$9–$25", true)).toBe("Kept 12 books priced $9–$25");
  });
});
