import { describe, expect, it } from "vitest";
import lineupFile from "../../../catalog/lineup.json";
import { classOf, departments, lineup, productCount, productPath, sizeCounts, store } from "./catalogue";
import { floor, scaleFor, shelves, type Placed } from "./shelf";

describe("size classes", () => {
  it.each([50, 100, 200, 300, 500, 750, 1000, 1500, 2000].map((mm, i) => [mm, i + 1]))("puts %i mm in class %i and 1 mm more in the next", (mm, id) =>
    expect([classOf(mm!), classOf(mm! + 1)]).toEqual([id, id! + 1]));
  it("has ten classes, the last one with no limit", () => expect([store.sizeClasses.length, classOf(1), classOf(99_999)]).toEqual([10, 1, 10]));
  it("counts every product in one class", () => expect(sizeCounts.reduce((a, b) => a + b)).toBe(productCount));
});

describe("the standing rows of the departments", () => {
  it.each(departments.map((d) => [d.id, d.row] as const))("%s stands inside its frame, side by side", (_, row) => {
    let end = 0;
    for (const item of row.items) {
      // A photo can reach a little under the floor, with its shadow.
      expect(item.x).toBeGreaterThanOrEqual(end - 1);
      expect(item.x + item.w).toBeLessThanOrEqual(row.w + 1);
      expect(item.y).toBeGreaterThanOrEqual(-row.h - 0.01);
      expect(item.y + item.h).toBeLessThanOrEqual(row.h * 0.2);
      end = item.x + item.w;
    }
  });
});

describe("the line-up on the home page", () => {
  it("overlaps only where the catalogue gives a gap below zero", () => {
    const over = lineup.filter((item, i) => i > 0 && item.x < lineup[i - 1]!.x + lineup[i - 1]!.wide - 0.01).map((i) => i.item);
    expect(over).toEqual(lineupFile.filter((e) => (e.gap ?? 0) < 0).map((e) => e.item));
    expect(lineup[0]!.x).toBeGreaterThan(0);
  });
  it("shows the whole product inside its photo, on the floor", () => {
    for (const i of lineup.filter((x) => !x.crop)) {
      expect(i.image.x, i.name).toBeLessThanOrEqual(i.x + 0.01);
      expect(i.image.x + i.image.w, i.name).toBeGreaterThanOrEqual(i.x + i.wide - 0.01);
      expect(i.image.h, i.name).toBeGreaterThanOrEqual(i.high - 0.01);
    }
  });
  it("gives each rod its class by the longest side, and has a product for every rod button", () => {
    for (const i of lineup) expect(i.rod, i.name).toBe(classOf(i.side));
    expect(new Set(lineup.map((i) => i.rod)).size).toBe(10);
  });
  it("links the first colour without a colour in the address", () =>
    expect([productPath({ slug: "a", colour: null }), productPath({ slug: "a", colour: "red" })]).toEqual(["/p/a", "/p/a?colour=red"]));
});

const thing = (wide: number, high: number) => ({ photo: { src: `${wide}x${high}` }, wide, high }) as Placed;

describe("shelves", () => {
  const sizes = [thing(2000, 900), thing(50, 50), thing(400, 1800), thing(900, 700), thing(30, 20), thing(1200, 400), thing(600, 600)];

  it("puts at most six things side by side on one floor, inside the frame", () => {
    const row = floor(sizes, 6, 4.4);
    expect(row.items.length).toBeLessThanOrEqual(6);
    let end = 0;
    for (const i of row.items) {
      expect(i.x).toBeGreaterThanOrEqual(end);
      expect(i.y).toBe(-i.h);
      expect(i.h).toBeLessThanOrEqual(row.h);
      end = i.x + i.w;
    }
    expect(end).toBeCloseTo(row.w, 1);
    expect(row.w / row.h).toBeLessThanOrEqual(4.4);
  });
  it("keeps the first two even when they are wider than the frame should be", () => expect(floor([thing(5000, 10), thing(5000, 10)], 5, 4.4).items).toHaveLength(2));
  it("gives an empty row for no things", () => expect(floor([], 5, 4.4)).toEqual({ w: 0, h: 0.1, items: [] }));
  it("fills each shelf up to its width, and loses nothing", () => {
    const out = shelves(sizes, 1000, 0.5, 100, 20);
    expect(out.flat()).toEqual(sizes);
    for (const shelf of out) if (shelf.length > 1) expect(shelf.reduce((sum, i) => sum + Math.max(100, i.wide * 0.5) + 20, -20)).toBeLessThanOrEqual(1000);
  });
  it("picks a scale at which the widest and the highest product fit", () => {
    const scale = scaleFor(sizes, 500, 300);
    expect(2000 * scale).toBeLessThanOrEqual(500);
    expect(1800 * scale).toBeLessThanOrEqual(300);
  });
});
