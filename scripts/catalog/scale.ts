// How large is the thing in a photo? The shop draws products next to each other at one scale,
// so every main photo needs its true width.
import type { PhotoFacts, Product } from "./files.ts";

type Facts = PhotoFacts[string];
const SIDES = [["w", "h", 0], ["w", "d", 0.12], ["d", "h", 0.3], ["h", "w", 0.3], ["d", "w", 0.3]] as const;
/** How much the shape of a photo may differ from the shape of the product, as a natural logarithm. */
const LIMIT = 0.3;

/**
 * Width in cm of what a main photo shows, without its shadow. `photoWidth` in the product file wins.
 * Without it, the two sides of the product that fit the shape of the photo best give the scale.
 * Null when no two sides fit: the photo shows a set, a folded blanket or only a part.
 */
export function shownWidth(p: Pick<Product, "size" | "scale" | "photoWidth">, facts: Facts): number | null {
  if (p.photoWidth) return p.photoWidth;
  if (p.scale) return p.size.d; // a shoe from the side
  const [left, top, right, bottom] = facts.box ?? [0, 0, 1, 1];
  const wide = (right - left) * facts.w;
  const high = (bottom - top) * facts.h;
  const off = SIDES.map(([a, b, less]) => ({ a, b, off: Math.abs(Math.log(p.size[a] / p.size[b]) - Math.log(wide / high)) + less }));
  const best = off.sort((x, y) => x.off - y.off)[0]!;
  if (best.off > LIMIT) return null;
  // The longer side decides. A view from the side changes the short one more.
  return p.size[best.a] >= p.size[best.b] ? p.size[best.a] : (p.size[best.b] * wide) / high;
}

/** Width in cm of the whole picture, shadow included. */
export function pictureWidth(p: Pick<Product, "size" | "scale" | "photoWidth">, facts: Facts): number | null {
  const [left, , right] = facts.box ?? [0, 0, 1, 1];
  const wide = shownWidth(p, facts);
  return wide === null ? null : wide / (right - left);
}

type Side = "w" | "d" | "h";
/**
 * The side of the product that lies across a main photo and the one that goes up, when the photo shows them at
 * their true length. The product page draws its measuring rods along them. A view from above makes things look
 * a little higher than they are, so the height has more room.
 */
export function shownSides(p: Pick<Product, "size" | "scale" | "photoWidth">, facts: Facts): { across: Side | null; up: Side | null } {
  const [left, top, right, bottom] = facts.box ?? [0, 0, 1, 1];
  const wide = shownWidth(p, facts);
  if (wide === null) return { across: null, up: null };
  const high = (wide * (bottom - top) * facts.h) / ((right - left) * facts.w);
  const near = (side: Side, shown: number, more: number) => shown / p.size[side] > 0.95 && shown / p.size[side] < 1 + more;
  const across = (["w", "d"] as const).find((side) => near(side, wide, 0.05)) ?? null;
  const up = (["h", "d"] as const).find((side) => side !== across && near(side, high, side === "h" ? 0.12 : 0.05)) ?? null;
  return { across, up };
}
