// The camera of the line-up. The drawing is in cm; the camera says how many pixels one cm has
// and where the left end of the drawing is. The floor is always the lower edge of the stage.
import type { LineupItem } from "../shop/catalogue";

export interface Camera { s: number; x: number }
export interface Frame { w: number; h: number; left: number; right: number }
export interface Rect { left: number; top: number; right: number; bottom: number }

const NARROW = 700;
const end = (items: LineupItem[]) => Math.max(...items.map((i) => i.x + i.wide));

/** The first picture: the smallest product, very near. The next one waits outside the frame. */
export function near(items: LineupItem[], f: Frame): Camera {
  const [one, two] = items as [LineupItem, LineupItem];
  const small = f.w < NARROW;
  const at = small ? 0.5 : 0.74;
  const middle = one.x + one.wide / 2;
  const s = Math.max((0.62 * f.h) / one.high / (small ? 1.5 : 1), ((1 - at) * f.w) / (two.x - middle));
  return { s, x: at * f.w - middle * s };
}

/** The whole line. A narrow screen shows the large end of it. */
export function far(items: LineupItem[], f: Frame): Camera {
  const width = end(items);
  const tallest = Math.max(...items.map((i) => i.high));
  const from = f.w < NARROW ? Math.min(...items.filter((i) => i.rod >= 8).map((i) => i.x)) : 0;
  const s = Math.min((f.right - f.left) / (width - from), (0.94 * f.h) / tallest);
  return { s, x: f.right - width * s };
}

/** The products of one size class, as large as the frame allows. */
export function close(items: LineupItem[], rod: number, f: Frame): Camera {
  const own = items.filter((i) => i.rod === rod);
  const from = Math.min(...own.map((i) => i.x));
  const width = end(own) - from;
  const tallest = Math.max(...own.map((i) => i.high));
  const small = f.w < NARROW;
  const left = small ? f.left : f.left + (f.right - f.left) * 0.47;
  const room = f.right - left;
  const s = Math.min(room / width, ((small ? 0.8 : 0.78) * f.h) / tallest);
  return { s, x: left + (room - width * s) / 2 - from * s };
}

export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/** A zoom that feels even: the scale changes by the same factor in equal times, around one fixed point. */
export function fly(a: Camera, b: Camera, t: number): Camera {
  const e = ease(t);
  if (Math.abs(a.s / b.s - 1) < 0.02) return { s: a.s + (b.s - a.s) * e, x: a.x + (b.x - a.x) * e };
  const s = a.s * (b.s / a.s) ** e;
  return { s, x: a.x + ((b.x - a.x) * (a.s - s)) / (a.s - b.s) };
}

/** The opening move. The left end stays near the middle for longer, so that nothing flies through the headline. */
export function open(a: Camera, b: Camera, t: number): Camera {
  const e = ease(t);
  return { s: a.s * (b.s / a.s) ** e, x: b.x + (a.x - b.x) * (1 - e) ** 0.6 };
}

/** Where a product is on the stage, in pixels. */
export const place = (i: LineupItem, c: Camera, f: Frame): Rect =>
  ({ left: c.x + i.x * c.s, right: c.x + (i.x + i.wide) * c.s, top: f.h - i.high * c.s, bottom: f.h });

export const touches = (a: Rect, b: Rect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Two lines of text above a product: its name and its measure. `y` is the line under them. */
export interface Label { name: string; at: number; y: number; anchor: "start" | "middle" | "end" }
export const labelWidth = (name: string) => name.length * 7.4;
export function labelBox(l: Label): Rect {
  const w = labelWidth(l.name);
  const left = l.anchor === "start" ? l.at : l.anchor === "end" ? l.at - w : l.at - w / 2;
  return { left, right: left + w, top: l.y - 42, bottom: l.y - 6 };
}
/** The labels that touch nothing: no block, and no label before them in the list. `sure` stays in any case. */
export function apart<T extends Label>(labels: T[], blocks: Rect[], sure?: T): T[] {
  const taken = [...blocks];
  return labels.filter((l) => {
    const box = labelBox(l);
    if (l !== sure && taken.some((b) => touches(b, box))) return false;
    taken.push(box);
    return true;
  });
}
