import { describe, expect, it } from "vitest";
import type { Line } from "../engine/types";
import { colourInfo, largest, standing } from "./lines";

const line = (src: string, w: number, h: number, size_class: number) => ({ photo: { src, w: 100, h: (100 * h) / w, mm: null }, size: { w, d: 10, h, g: null }, size_class }) as Line;

describe("lines of a cart or an order", () => {
  it("links the product page in the colour and size of the line", () => {
    expect(colourInfo({ sku: "101014-forest-green", item: 101014, colour: "forest-green", slug: "sofa" } as Line)).toEqual({ path: "/p/sofa", query: { colour: "forest-green" } });
    expect(colourInfo({ sku: "163055-tan-40", item: 163055, colour: "tan", slug: "boot" } as Line)).toEqual({ path: "/p/boot", query: { colour: "tan", size: "40" } });
  });
  it("shows the largest thing first and each photo one time", () => {
    const row = standing([line("cup", 80, 100, 2), line("sofa", 2000, 800, 9), line("cup", 80, 100, 2)]);
    expect(row.items.map((i) => i.src)).toEqual(["sofa", "cup"]);
  });
  it("takes the size class of the largest thing, or the first class for none", () => expect([largest([line("a", 1, 1, 3), line("b", 1, 1, 8)]), largest([])]).toEqual([8, 1]));
});
