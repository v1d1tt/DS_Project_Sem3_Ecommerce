import { describe, expect, it } from "vitest";
import type { Facet, Listing, Query, Reading } from "../engine/types";
import { readQuery } from "../shop/query";
import { amount, between, chipsOf, flip, limit, spaceText } from "./chips";

const facet = (id: string, over: Partial<Facet> = {}) => ({ id, name: id, kind: "list", unit: "", values: [], range: null, ...over }) as Facet;
const value = (id: string, name: string, on = true) => ({ id, name, on, count: 1, swatch: null });
const range = (from: number | null, to: number | null) => ({ min: 0, max: 100, from, to, bars: [] });
const listing = (facets: Facet[], readings: Reading[] = []) => ({ facets, readings }) as unknown as Listing;
const changed = (q: Query, edit: (q: Query) => void) => { const next = structuredClone(q); edit(next); return next; };

describe("words for limits", () => {
  it("writes each unit", () =>
    expect([amount(6000, "cents"), amount(6050, "cents"), amount(900, "mm"), amount(1500, "g"), amount(750, "ml"), amount(4, "")]).toEqual(["$60", "$60.50", "90 cm", "1.5 kg", "750 ml", "4"]));
  it("writes a range with one or two ends", () => expect([between(null, 6000, "cents"), between(2000, null, "cents"), between(2000, 6000, "cents")]).toEqual(["up to $60", "$20 and up", "$20 to $60"]));
  it("writes the sides of a space that are set", () => expect(spaceText({ w: 900, d: null, h: 2000 })).toBe("W 90 cm × H 200 cm"));
});

describe("changing a filter", () => {
  const start = readQuery({});
  it("turns a value on and off again", () => {
    for (const [id, v] of [["colour", "red"], ["size_class", "3"], ["rating", "4"], ["sale", "sale"], ["shape", "round"]] as const) {
      const on = changed(start, flip(facet(id), v));
      expect(on.filters, id).not.toEqual(start.filters);
      const off = changed(on, flip(facet(id), v)).filters;
      expect({ ...off, attributes: {} }, id).toEqual(start.filters);
      expect(Object.values(off.attributes).flat(), id).toEqual([]);
    }
  });
  it("stores a size as a number and replaces one rating with another", () => {
    expect(changed(start, flip(facet("size_class"), "3")).filters.size_class).toEqual([3]);
    expect(changed(changed(start, flip(facet("rating"), "4")), flip(facet("rating"), "3")).filters.rating).toBe(3);
  });
  it("sets and removes a range, for the price and for an attribute", () => {
    expect(changed(start, limit(facet("price"), null, 6000)).filters.price).toEqual({ from: null, to: 6000 });
    const set = changed(start, limit(facet("seat-height"), 400, null));
    expect(set.filters.attributes).toEqual({ "seat-height": ["400.."] });
    expect(changed(set, limit(facet("seat-height"), null, null))).toEqual(start);
  });
});

describe("chips", () => {
  const query = readQuery({ colour: "red", size: "3", rating: "4", price: "-6000", width: "-900", fits: "900x400x2000", "a.seats": "2", "a.capacity": "500..900" });
  const facets = [
    facet("colour", { values: [value("red", "Red"), value("blue", "Blue", false)] }),
    facet("size_class", { kind: "size", values: [value("3", "10 to 20 cm")] }),
    facet("rating", { values: [value("4", "4 and up")] }),
    facet("price", { kind: "range", unit: "cents", range: range(null, 6000) }),
    facet("seats", { name: "Seats", values: [value("2", "2")] }),
    facet("capacity", { name: "Capacity", kind: "range", unit: "ml", range: range(500, 900) }),
  ];

  it("says each limit in words", () =>
    expect(chipsOf(query, listing(facets), new Set()).map((c) => c.text)).toEqual([
      "Red", "10 to 20 cm", "4 stars and up", "Up to $60", "Seats 2", "Capacity 500 ml to 900 ml", "Up to 90 cm wide", "Fits W 90 cm × D 40 cm × H 200 cm",
    ]));
  it("takes its own limit away, and no other", () => {
    let q = query;
    for (const chip of chipsOf(query, listing(facets), new Set())) {
      const next = changed(q, chip.off);
      expect(next, chip.text).not.toEqual(q);
      q = next;
    }
    expect({ ...q.filters, attributes: {} }).toEqual(readQuery({}).filters);
    expect(Object.values(q.filters.attributes).flat()).toEqual([]);
  });
  it("leaves out what the address path sets", () => expect(chipsOf(readQuery({}), listing(facets), new Set(["colour", "price"])).map((c) => c.key)).not.toContain("colour-red"));
  it("shows a limit from the words one time, and takes it out of the text", () => {
    const readings = [{ kind: "colour", value: "red", phrase: "red", without: "lamp", label_from: null, label_to: null }] as Reading[];
    const [chip, ...rest] = chipsOf(readQuery({ q: "red lamp" }), listing([facets[0]!], readings), new Set());
    expect([chip!.text, rest.length, changed(readQuery({ q: "red lamp" }), chip!.off).text]).toEqual(["Red", 0, "lamp"]);
  });
  it("words each kind of limit that was read from the text", () => {
    const read = (kind: Reading["kind"], from: number | null, to: number | null, word: string | null = null) => ({ kind, label_from: from, label_to: to, value: word, phrase: kind, without: "" }) as Reading;
    const readings = [read("price", null, 5000), read("width", null, 900), read("height", 500, null), read("sale", null, null), read("sort", null, null, "price-up"), read("for", null, null, "cats")];
    expect(chipsOf(readQuery({}), listing([], readings), new Set()).map((c) => c.text)).toEqual(["Up to $50", "Up to 90 cm wide", "50 cm and up high", "On offer", "Price, low to high", "For cats"]);
  });
});
