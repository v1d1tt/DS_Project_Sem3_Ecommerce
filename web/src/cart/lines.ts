// Helpers for the things in a cart or an order.
import type { Line } from "../engine/types";
import type { StandingRow } from "../shop/catalogue";
import { floor, shown } from "../shop/shelf";

/** The product page in the colour and size of a line. The sku is item-colour or item-colour-size. */
export function colourInfo(line: Line) {
  const size = line.sku.slice(`${line.item}-${line.colour}-`.length);
  return { path: `/p/${line.slug}`, query: { colour: line.colour, ...(size ? { size } : {}) } };
}

/** The things of an order on one floor at one scale, the largest first. */
export function standing(lines: Line[], most = 6, ratio = 4.4): StandingRow {
  const things = new Map(lines.map((l) => [l.photo.src, shown(l.photo, l.size)]));
  return floor([...things.values()].sort((a, b) => b.wide * b.high - a.wide * a.high), most, ratio);
}
export const largest = (lines: Line[]) => Math.max(1, ...lines.map((l) => l.size_class));
