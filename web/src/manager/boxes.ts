// Which box an order goes in. Inner measures in mm, the smallest box first.
import type { Line } from "../engine/types";

export interface Box { name: string; w: number; d: number; h: number }
export const BOXES: Box[] = [
  { name: "Envelope", w: 250, d: 180, h: 30 },
  { name: "Small box", w: 300, d: 220, h: 120 },
  { name: "Medium box", w: 450, d: 350, h: 250 },
  { name: "Long box", w: 1200, d: 250, h: 250 },
  { name: "Large box", w: 600, d: 450, h: 450 },
  { name: "Extra large box", w: 1000, d: 600, h: 600 },
];
/** Several things never fill a box to the last corner. */
const FILL = 0.75;

const sides = (s: { w: number; d: number; h: number }) => [s.w, s.d, s.h].sort((a, b) => b - a) as [number, number, number];
const volume = (s: { w: number; d: number; h: number }) => s.w * s.d * s.h;

/** The smallest box for these things, or null when one of them is too large for every box. */
export function boxFor(lines: Pick<Line, "size" | "qty">[]): Box | null {
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const all = lines.reduce((sum, l) => sum + volume(l.size) * l.qty, 0);
  return BOXES.find((box) => {
    const room = sides(box);
    const goesIn = lines.every((l) => sides(l.size).every((side, i) => side <= room[i]!));
    return goesIn && (count === 1 || all <= volume(box) * FILL);
  }) ?? null;
}

/** All things together in grams, or null when one weight is not known. */
export function weightOf(lines: Pick<Line, "size" | "qty">[]): number | null {
  let sum = 0;
  for (const l of lines) {
    if (l.size.g === null) return null;
    sum += l.size.g * l.qty;
  }
  return sum;
}
