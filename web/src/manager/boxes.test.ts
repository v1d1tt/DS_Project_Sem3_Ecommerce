import { describe, expect, it } from "vitest";
import { BOXES, boxFor, weightOf } from "./boxes";

const line = (w: number, d: number, h: number, qty = 1, g: number | null = 100) => ({ size: { w, d, h, g }, qty });

describe("boxFor", () => {
  it("takes the smallest box, also when the thing has to lie on its side", () => {
    expect(boxFor([line(240, 170, 20)])?.name).toBe("Envelope");
    expect(boxFor([line(20, 240, 170)])?.name).toBe("Envelope");
    expect(boxFor([line(100, 100, 210)])?.name).toBe("Small box");
  });
  it("gives each box the things that fill it to the last corner", () => {
    for (const box of BOXES) expect(boxFor([line(box.w, box.d, box.h)])).toEqual(box);
  });
  it("leaves room for paper when there is more than one thing", () => {
    expect(boxFor([line(150, 220, 120)])?.name).toBe("Small box");
    expect(boxFor([line(150, 220, 120, 2)])?.name).toBe("Medium box");
  });
  it("gives no box when one thing is too large", () => {
    expect(boxFor([line(1970, 80, 1360), line(90, 90, 160)])).toBeNull();
  });
});

describe("weightOf", () => {
  it("adds all things", () => expect(weightOf([line(1, 1, 1, 2, 300), line(1, 1, 1, 1, 50)])).toBe(650));
  it("gives nothing when one weight is not known", () => expect(weightOf([line(1, 1, 1, 1, 300), line(1, 1, 1, 1, null)])).toBeNull());
});
