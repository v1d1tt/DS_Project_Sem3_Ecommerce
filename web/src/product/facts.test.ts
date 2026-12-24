import { describe, expect, it } from "vitest";
import type { Photo } from "../engine/types";
import { store } from "../shop/catalogue";
import { deliveryOf, fitIn, photoFor, ratingsOf } from "./facts";

const size = (w: number, d: number, h: number, g: number | null = null) => ({ w, d, h, g });

describe("does it fit", () => {
  it("names the side with the least room, and how much", () => {
    expect(fitIn(size(500, 300, 800), { w: 600, d: 310, h: 1000 }, true)).toEqual({ fits: true, turned: false, side: "d", mm: 10 });
    expect(fitIn(size(500, 300, 800), { w: 600, d: 400, h: 700 }, true)).toEqual({ fits: false, turned: false, side: "h", mm: -100 });
  });
  it("turns a thing when only that helps", () => {
    expect(fitIn(size(500, 300, 800), { w: 320, d: 600, h: null }, true)).toEqual({ fits: true, turned: true, side: "w", mm: 20 });
    expect(fitIn(size(500, 300, 800), { w: 320, d: 600, h: null }, false)).toMatchObject({ fits: false, turned: false, side: "w" });
  });
  it("says nothing about a space with no sides", () => expect(fitIn(size(1, 1, 1), { w: null, d: null, h: null }, true)).toBeNull());
});

describe("ratings", () => {
  it("counts the visitor's own stars", () => {
    expect(ratingsOf([0, 0, 0, 2, 2])).toEqual({ counts: [0, 0, 0, 2, 2], all: 4, average: 4.5 });
    expect(ratingsOf([0, 0, 0, 2, 2], 1)).toEqual({ counts: [1, 0, 0, 2, 2], all: 5, average: 3.8 });
  });
  it("gives 0 for no ratings", () => expect(ratingsOf([0, 0, 0, 0, 0])).toEqual({ counts: [0, 0, 0, 0, 0], all: 0, average: 0 }));
});

describe("delivery of one product", () => {
  const { large, options } = store.delivery;
  it("sends large or heavy things with two people", () => {
    const way = (...of: Parameters<typeof size>) => deliveryOf(size(...of), 100).option.for;
    expect(way(10, 10, 10, large.g)).toBe("parcel");
    expect(way(10, 10, 10, large.g + 1)).toBe("large");
    expect(way(large.side + 1, 10, large.middle + 1, large.side_g - 1)).toBe("parcel");
    expect(way(large.side + 1, 10, large.middle + 1, large.side_g)).toBe("large");
    expect(way(large.side + 1, large.thick, large.middle + 1)).toBe("parcel");
    expect(way(large.side + 1, large.thick + 1, large.middle + 1)).toBe("large");
    // A yoga towel, a rug without a weight, a pendant lamp and a sofa.
    expect([way(610, 1830, 3, 390), way(2388, 3200, 32), way(236, 236, 1524, 1680), way(2029, 909, 841, 47_600)]).toEqual(["parcel", "parcel", "parcel", "large"]);
  });
  it("is free from the price in the store settings", () => {
    const from = options.find((o) => o.for === "parcel")!.freeFrom!;
    expect([deliveryOf(size(10, 10, 10), from).free, deliveryOf(size(10, 10, 10), from - 1).free]).toEqual([true, false]);
  });
});

describe("the photo for another size", () => {
  const photo = (mm: number): Photo => ({ src: "", w: 100, h: 100, kind: "main", mm, box: null, tone: null, note: "" });
  const none = { across: null, up: null };
  it("grows with the side that it shows", () => {
    expect(photoFor(photo(410), { across: "w", up: null }, size(400, 200, 550), size(520, 300, 780)).mm).toBeCloseTo(533);
    expect(photoFor(photo(300), { across: null, up: "h" }, size(400, 200, 500), size(400, 200, 750)).mm).toBeCloseTo(450);
  });
  it("grows with the longest side when it shows a corner", () => expect(photoFor(photo(1200), none, size(1000, 700, 200), size(500, 400, 100)).mm).toBeCloseTo(600));
  it("stays the same when the thing is folded up in it", () => expect(photoFor(photo(450), none, size(2290, 2590, 5), size(1680, 2440, 5)).mm).toBe(450));
});
