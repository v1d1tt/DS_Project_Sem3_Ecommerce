import { describe, expect, it } from "vitest";
import { parseQuery, stringifyQuery } from "vue-router";
import type { Query, Range } from "../engine/types";
import { departments, makers } from "./catalogue";
import { noFilters, PER_PAGE, readQuery, SORTS, writeQuery } from "./query";

/** The address as the router writes it and reads it again. */
const travel = (q: Query, place = {}) => readQuery(parseQuery(stringifyQuery(writeQuery(q, place))), place);

/** A small seeded generator: the same queries in every run. */
function generator(seed: number) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
  const pick = <T>(all: readonly T[]) => all[int(0, all.length - 1)]!;
  const some = <T>(all: readonly T[]) => [...new Set(Array.from({ length: next() < 0.6 ? 0 : int(1, 3) }, () => pick(all)))];
  const maybe = <T>(make: () => T) => (next() < 0.7 ? null : make());
  const range = (): Range => pick([() => ({ from: int(0, 900), to: null }), () => ({ from: null, to: int(0, 90_000) }), () => ({ from: int(0, 500), to: int(500, 999_999_999) })])();
  return (): Query => {
    const f = noFilters();
    f.category = some(departments.flatMap((d) => d.categories.map((c) => c.id)));
    f.maker = some(makers);
    f.colour = some(["red", "blue", "navy", "multi"]);
    f.material = some(["cast iron", "stainless steel", "wood"]);
    f.size_class = some([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    f.price = maybe(range);
    f.width = maybe(range);
    f.depth = maybe(range);
    f.height = maybe(range);
    f.fits = maybe(() => ({ w: int(1, 9999), d: next() < 0.5 ? null : int(1, 9999), h: int(1, 9999) }));
    f.rating = maybe(() => int(0, 5));
    f.sale = next() < 0.3;
    f.in_stock = next() < 0.3;
    f.is_new = next() < 0.3;
    for (const id of some(["seats", "seat-height", "bulb", "capacity"])) f.attributes[id] = pick([["2"], ["400..500"], ["..900", "E27"], ["round", "oval"]]);
    const text = Array.from({ length: int(0, 6) }, () => pick(["lamp", "&", "#", "?", "=", "+", "%20", "under", "$60", "ü", "a b", "/", "'", '"'])).join(" ").trim();
    return { text, department: maybe(() => pick(departments).id), filters: f, sort: pick(SORTS).id, page: int(1, 400), per_page: PER_PAGE };
  };
}

describe("the address holds the whole search", () => {
  it("gives the same query after writing and reading, for 500 queries", () => {
    const make = generator(20261224);
    for (let n = 0; n < 500; n++) {
      const q = make();
      expect(travel(q), stringifyQuery(writeQuery(q))).toEqual(q);
    }
  });
  it("leaves the parts that the path sets out of the address", () => {
    const q = readQuery({}, { department: "furniture", category: "sofas" });
    expect(writeQuery(q, { department: "furniture", category: "sofas" })).toEqual({});
    expect(travel(q, { department: "furniture", category: "sofas" })).toEqual(q);
  });
  it("is empty when nothing is asked", () => expect(writeQuery(readQuery({}))).toEqual({}));
});

describe("an old or broken address", () => {
  const long = "x".repeat(10_000);
  const odd: string[] = [
    "page=-3", "page=0", "page=abc", "page=1.5", "page=1e9", "page=99999999999999999999",
    "price=abc-def", "price=-", "price=1e3-2e3", "width=NaN", "depth=12345678901-", "height=--5",
    "fits=axbxc", "fits=0x0x0", "fits=100x200", "fits=1x2x3x4",
    "rating=high", "rating=-1", "size=abc,0,11,-1,Infinity", "sort=drop-table", "sale=yes&stock=true&new=2",
    "nonsense=1&filter[x]=2&__proto__=3", `q=${long}&in=&colour=,,,`, "q=a&q=b&page=2&page=9&colour=red&colour=blue", "q&page&price&fits&a.seats",
  ];
  it.each(odd)("gives whole numbers and a known sort for %s", (address) => {
    const q = readQuery(parseQuery(address));
    const f = q.filters;
    const numbers = [f.price, f.width, f.depth, f.height].flatMap((r) => (r ? [r.from, r.to] : [])).concat(f.rating, f.fits ? [f.fits.w, f.fits.d, f.fits.h] : []);
    for (const n of numbers) expect(n === null || (Number.isInteger(n) && n >= 0)).toBe(true);
    expect(f.size_class.every((n) => Number.isInteger(n) && n >= 1 && n <= 10)).toBe(true);
    expect(Number.isInteger(q.page) && q.page >= 1).toBe(true);
    expect(SORTS.map((s) => s.id)).toContain(q.sort);
    expect(q.text.length).toBeLessThanOrEqual(120);
  });
  it("takes the first value of a key that is there twice", () => {
    const q = readQuery(parseQuery("q=a&q=b&page=2&page=9&colour=red&colour=blue"));
    expect([q.text, q.page, q.filters.colour]).toEqual(["a", 2, ["red"]]);
  });
  it("ignores flags and ranges that it cannot read", () => expect(readQuery(parseQuery("sale=yes&price=abc-def&fits=0x0x0&page=-3&sort=x")).filters).toEqual(noFilters()));
  it("cuts a very long search text to 120 characters", () => expect(readQuery({ q: long }).text).toBe("x".repeat(120)));
  it("ignores a size class that is not a whole number", () => expect(readQuery({ size: "2.5" }).filters.size_class).toEqual([]));
  it("puts the ends of a range in order", () => expect(readQuery({ price: "900-100" }).filters.price).toEqual({ from: 100, to: 900 }));
  it("reads a side of 0 as open, and stops at the largest space", () => expect(readQuery({ fits: "0x50x999999999" }).filters.fits).toEqual({ w: null, d: 50, h: 99_999 }));
});
