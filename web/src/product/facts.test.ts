import { describe, expect, it } from "vitest";
import { store } from "../shop/catalogue";
import { deliveryOf, fitIn, ratingsOf } from "./facts";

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
    expect(deliveryOf(size(large.side, 10, 10, large.g), 100).option.for).toBe("parcel");
    expect(deliveryOf(size(large.side + 1, 10, 10), 100).option.for).toBe("large");
    expect(deliveryOf(size(10, 10, 10, large.g + 1), 100).option.for).toBe("large");
  });
  it("is free from the price in the store settings", () => {
    const from = options.find((o) => o.for === "parcel")!.freeFrom!;
    expect([deliveryOf(size(10, 10, 10), from).free, deliveryOf(size(10, 10, 10), from - 1).free]).toEqual([true, false]);
  });
});
