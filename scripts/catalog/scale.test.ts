// @vitest-environment node
import { describe, expect, it } from "vitest";
import { shopFile } from "./build.ts";
import { pictureWidth, shownSides, shownWidth } from "./scale.ts";
import type { Catalog } from "./read.ts";

const size = { w: 200, d: 90, h: 80 };
const facts = (w: number, h: number, box?: [number, number, number, number]) => (box ? { w, h, box } : { w, h });

describe("the width of what a photo shows", () => {
  it("is the width of the product for a photo from the front", () => expect(shownWidth({ size }, facts(1000, 400))).toBe(200));
  it("is the depth of the product for a photo from the side", () => expect(shownWidth({ size: { w: 60, d: 180, h: 80 } }, facts(900, 400))).toBe(180));
  it("comes from the longer side when the other one is the longer of the product", () => expect(shownWidth({ size: { w: 30, d: 30, h: 150 } }, facts(200, 1000))).toBeCloseTo(30));
  it("is not known when the photo has another shape", () => expect(shownWidth({ size }, facts(100, 1000))).toBeNull());
  it("is the depth for a shoe, seen from the side", () => expect(shownWidth({ size, scale: "eu-men" }, facts(1, 1))).toBe(90));
  it("is the width that the product file gives, when it gives one", () => expect(shownWidth({ size, photoWidth: 33 }, facts(100, 1000))).toBe(33));
  it("does not count the shadow around the product", () => {
    const shadow = facts(1000, 1000, [0.25, 0.3, 0.75, 0.5]);
    expect([shownWidth({ size }, shadow), pictureWidth({ size }, shadow), pictureWidth({ size }, facts(100, 1000))]).toEqual([200, 400, null]);
  });
  it("names the sides that the photo shows at their true length", () => {
    expect(shownSides({ size }, facts(1000, 400))).toEqual({ across: "w", up: "h" });
    expect(shownSides({ size }, facts(100, 1000))).toEqual({ across: null, up: null });
  });
});

describe("products next to each other", () => {
  const product = (item: number, w: number, h: number) => ({ item, slug: `p${item}`, name: "n", price: 1, size: { w, d: w, h }, maker: "m", department: "d", category: "c", colours: [{ name: "Red", photos: [{ file: "1", kind: "main" }] }] });
  const stand = (entries: object[]) => shopFile({
    store: { sizeClasses: [{ id: 1, upTo: null }], delivery: { large: { kg: 1, side: 1, middle: 1, sideKg: 1, thick: 1 }, options: [] }, promos: [], returns: {} },
    departments: { departments: [{ id: "d", sign: { item: 1, colour: "red" }, row: entries, categories: [] }] },
    products: [product(1, 10, 10), product(2, 100, 50)], photos: { "1/1": facts(100, 100), "2/1": facts(100, 50) }, models: {}, lineup: entries, rooms: [],
  } as unknown as Catalog);

  it("stand at one scale with a small gap that grows with their width", () => {
    const [small, large] = stand([{ item: 1, colour: "red" }, { item: 2, colour: "red" }]).lineup;
    expect([small!.wide, small!.high, large!.wide, large!.high]).toEqual([10, 10, 100, 50]);
    expect(small!.x).toBeCloseTo(2.2);
    expect(large!.x - small!.x - small!.wide).toBe(9);
  });
  it("overlap by the gap below zero that the catalogue gives", () => {
    const [first, front] = stand([{ item: 2, colour: "red" }, { item: 1, colour: "red", gap: -40 }]).lineup;
    expect(front!.x).toBe(first!.x + first!.wide - 40);
  });
  it("hang from the upper edge of a department row when they hang", () => {
    const { row } = stand([{ item: 1, colour: "red", hang: true }, { item: 2, colour: "red" }]).departments[0]!;
    expect([row.items[0]!.y, row.items[1]!.y]).toEqual([-row.h, -50]);
  });
});
