import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { paintOver, type Mark } from "./retouch.ts";

/** A grey ramp from left to right with a black word in the middle. */
function ramp() {
  const data = new Uint8Array(40 * 20 * 3);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) data.fill(x >= 15 && x < 25 && y >= 8 && y < 10 ? 0 : 100 + x * 2, (y * 40 + x) * 3, (y * 40 + x) * 3 + 3);
  return { data, width: 40, height: 20 };
}

describe("painting over a mark", () => {
  const ways: [string, Omit<Mark, "area">][] = [["smooth", {}], ["from another place", { from: [0, 5] }], ["along a direction", { along: [1, 0] }]];
  for (const [name, way] of ways) {
    test(name, () => {
      const image = ramp();
      paintOver(image, { area: [13, 6, 27, 14], ...way });
      for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) expect(Math.abs(image.data[(y * 40 + x) * 3]! - (100 + x * 2))).toBeLessThanOrEqual(1);
    });
  }

  test("white, for a reflection", () => {
    const image = ramp();
    paintOver(image, { area: [13, 6, 27, 14], white: true });
    expect(image.data[(10 * 40 + 20) * 3]).toBe(255);
    expect(image.data[(2 * 40 + 20) * 3]).toBe(140);
  });

  test("every area in the list is a rectangle or a shape", () => {
    const { about, ...photos } = JSON.parse(readFileSync("catalog/retouch.json", "utf8")) as Record<string, Mark[]>;
    for (const mark of Object.values(photos).flat()) expect(mark.area.length === 4 || (mark.area.length >= 6 && mark.area.length % 2 === 0)).toBe(true);
    expect(about).toBeTypeOf("string");
  });
});
