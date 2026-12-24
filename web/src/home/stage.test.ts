import { describe, expect, it } from "vitest";
import { lineup } from "../shop/catalogue";
import { apart, close, far, fly, labelBox, near, open, place, touches, type Camera, type Frame, type Label } from "./stage";

const WIDE: Frame[] = [{ w: 700, h: 544, left: 25, right: 675 }, { w: 1440, h: 560, left: 52, right: 1388 }, { w: 1920, h: 800, left: 240, right: 1680 }];
const NARROW: Frame[] = [{ w: 320, h: 544, left: 16, right: 304 }, { w: 699, h: 700, left: 25, right: 674 }];
const rods = Array.from({ length: 10 }, (_, i) => i + 1);

describe("the first picture", () => {
  // The page draws it one time, for the frame of the ready-made HTML.
  it("has the smallest product in view and the next one outside the frame", () => {
    const f = WIDE[1]!;
    const [one, two] = [place(lineup[0]!, near(lineup, f), f), place(lineup[1]!, near(lineup, f), f)];
    expect(one.left).toBeGreaterThan(0);
    expect(one.right).toBeLessThan(f.w);
    expect(two.left).toBeGreaterThanOrEqual(f.w - 0.01);
  });
});

describe("the whole line", () => {
  it.each(WIDE)("is between the margins at $w px", (f) => {
    const camera = far(lineup, f);
    for (const item of lineup) {
      const r = place(item, camera, f);
      expect(r.left).toBeGreaterThanOrEqual(f.left - 0.01);
      expect(r.right).toBeLessThanOrEqual(f.right + 0.01);
      expect(r.top).toBeGreaterThanOrEqual(0);
    }
  });
  it.each(NARROW)("shows the large end on a screen of $w px", (f) => {
    const large = lineup.filter((i) => i.rod >= 8).map((i) => place(i, far(lineup, f), f));
    expect(Math.min(...large.map((r) => r.left))).toBeGreaterThanOrEqual(-0.01);
    expect(Math.max(...large.map((r) => r.right))).toBeCloseTo(f.right);
  });
});

describe("one size", () => {
  it.each([...WIDE, ...NARROW])("shows every rod inside the frame at $w px", (f) => {
    for (const rod of rods) {
      const camera = close(lineup, rod, f);
      for (const r of lineup.filter((i) => i.rod === rod).map((i) => place(i, camera, f))) {
        expect(r.left, `rod ${rod}`).toBeGreaterThanOrEqual(f.left - 0.01);
        expect(r.right, `rod ${rod}`).toBeLessThanOrEqual(f.right + 0.01);
        expect(r.top, `rod ${rod}`).toBeGreaterThanOrEqual(0.19 * f.h);
      }
    }
  });
});

describe("camera moves", () => {
  const a: Camera = { s: 10, x: 0 };
  const b: Camera = { s: 1, x: 90 };
  it.each([["fly", fly], ["open", open]] as const)("%s starts at the first camera and ends at the second", (_, move) => {
    for (const [t, camera] of [[0, a], [1, b]] as const) {
      expect(move(a, b, t).s).toBeCloseTo(camera.s);
      expect(move(a, b, t).x).toBeCloseTo(camera.x);
    }
  });
  it("flies around one point that does not move", () => {
    // The point at 10 cm is at 100 px in both cameras.
    for (const t of [0.25, 0.5, 0.75]) { const c = fly(a, b, t); expect(c.x + 10 * c.s).toBeCloseTo(100); }
  });
  it("slides when both scales are almost the same", () => expect(fly({ s: 2, x: 0 }, { s: 2, x: 100 }, 0.5)).toEqual({ s: 2, x: 50 }));
  it("calls two boxes with a shared edge apart", () => {
    const box = { left: 0, top: 0, right: 10, bottom: 10 };
    expect([touches(box, { ...box, left: 10, right: 20 }), touches(box, { ...box, left: 9, right: 20 })]).toEqual([false, true]);
  });
});

describe("labels", () => {
  const at = (name: string, x: number, y = 100): Label => ({ name, at: x, y, anchor: "start" });
  const button = { left: 0, right: 200, top: 40, bottom: 90 };
  it("drops a label that touches the words or the buttons", () => {
    expect(apart([at("Blue halo ring set", 10), at("Sorrel tufted sofa", 400)], [button]).map((l) => l.name)).toEqual(["Sorrel tufted sofa"]);
  });
  it("drops the later one of two labels that touch", () => {
    expect(apart([at("Quiet pedestal fan", 400), at("Sorrel tufted sofa", 450), at("Pomona circle bag", 700)], []).map((l) => l.name)).toEqual(["Quiet pedestal fan", "Pomona circle bag"]);
  });
  it("keeps the label of the product under the pointer", () => {
    const own = at("Blue halo ring set", 10);
    expect(apart([own, at("Hat and coat hooks", 20)], [button], own)).toEqual([own]);
  });
  it("counts the side on which the text starts", () => {
    const box = { name: "0123456789", at: 100, y: 50 };
    expect((["start", "middle", "end"] as const).map((anchor) => labelBox({ ...box, anchor }).left)).toEqual([100, 63, 26]);
  });
});
