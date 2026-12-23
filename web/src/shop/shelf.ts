// Products at one scale: how large each photo is, and which ones stand together on a shelf.
import type { Card, Photo, Size } from "../engine/types";
import type { StandingRow } from "./catalogue";

export interface Shown { photo: Photo; /** Size of the picture in mm. */ wide: number; high: number }
export interface Placed extends Shown { card: Card }

/** A photo with its true size. */
export function shown(photo: Photo, size: Size): Shown {
  const wide = photo.mm ?? size.w;
  return { photo, wide, high: (wide * photo.h) / photo.w };
}
/** The photo that a card shows. */
export const placed = (card: Card): Placed => ({ card, ...shown(card.colours[card.colour]!.photo, card.size) });

/** Pixels in one mm, so that the highest and the widest product fit. */
export const scaleFor = (items: Placed[], widest: number, highest: number) =>
  Math.min(highest / Math.max(...items.map((i) => i.high)), widest / Math.max(...items.map((i) => i.wide)));

/** Fills shelves of `width` pixels from the left. Each product gets at least `least` pixels, so its label fits. */
export function shelves(items: Placed[], width: number, scale: number, least: number, gap: number): Placed[][] {
  const out: Placed[][] = [];
  let left = 0;
  for (const item of items) {
    const need = Math.max(least, item.wide * scale);
    if (!out.length || left < need) { out.push([]); left = width; }
    out[out.length - 1]!.push(item);
    left -= need + gap;
  }
  return out;
}

/** The first things on one floor, for the head of a page. In cm, like the rows in the shop file. */
export function floor(all: Shown[], most: number, ratio: number): StandingRow {
  const items: (Shown & { x: number })[] = [];
  let x = 0;
  for (const p of all) {
    const gap = items.length ? Math.max(20, Math.min(120, p.wide * 0.12)) : 0;
    const highest = Math.max(p.high, ...items.map((i) => i.high));
    if (items.length >= 2 && (x + gap + p.wide) / highest > ratio) continue;
    items.push({ ...p, x: x + gap });
    x += gap + p.wide;
    if (items.length === most) break;
  }
  const cm = (mm: number) => Math.round(mm) / 10;
  return { w: cm(x), h: cm(Math.max(1, ...items.map((i) => i.high)) * 1.04), items: items.map((i) => ({ src: i.photo.src, x: cm(i.x), y: cm(-i.high), w: cm(i.wide), h: cm(i.high) })) };
}
