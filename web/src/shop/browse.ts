// Sort and price range on the shelf: reading them from the URL, writing them
// back, and the plain-English readout. Pure functions, so they are unit tested.
import type { BrowseResult, Sort } from "../engine/protocol";

export const SORTS: { value: Sort; label: string }[] = [
  { value: "relevance", label: "Best match" },
  { value: "title", label: "Title A-Z" },
  { value: "price_asc", label: "Price low to high" },
  { value: "price_desc", label: "Price high to low" },
];

/** A sort name from the URL; anything unknown is the default. */
export function readSort(v: unknown): Sort {
  return SORTS.find((s) => s.value === v)?.value ?? "relevance";
}

/** A whole-dollar price from the URL; null when it is missing or not a plain number. */
export function readDollars(v: unknown): number | null {
  return typeof v === "string" && /^\d{1,5}$/.test(v) ? Number(v) : null;
}

/**
 * Fit a range to the shop's whole-dollar bounds. A reversed range is swapped.
 * An end that sits on its bound is `null` (no filter on that side).
 */
export function normalizeRange(min: number | null, max: number | null, lo: number, hi: number): { min: number | null; max: number | null } {
  let a = min ?? lo;
  let b = max ?? hi;
  if (a > b) [a, b] = [b, a];
  a = Math.min(Math.max(a, lo), hi);
  b = Math.min(Math.max(b, lo), hi);
  return { min: a <= lo ? null : a, max: b >= hi ? null : b };
}

/** The cents the engine gets: the top end counts the whole dollar ($25 means up to $25.99). */
export function dollarsToCents(minD: number, maxD: number): [number, number] {
  return [minD * 100, maxD * 100 + 99];
}

/** The URL query for the current state; defaults are left out. */
export function buildQuery(q: string, sort: Sort, min: number | null, max: number | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (q.trim()) out.q = q;
  if (sort !== "relevance") out.sort = sort;
  if (min !== null) out.min = String(min);
  if (max !== null) out.max = String(max);
  return out;
}

export function ordinal(n: number): string {
  const tail = n % 100;
  if (tail >= 11 && tail <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;

export function rangeLabel(minD: number, maxD: number): string {
  return `$${minD}–$${maxD}`;
}

/** "63 books, the 41st to 103rd cheapest in the shop" */
export function rankText(r: Pick<BrowseResult, "books" | "cheapest_rank" | "dearest_rank" | "in_range">, shopSize: number): string {
  const n = r.books.length;
  if (r.in_range === 0) return "no book in the shop costs this much";
  if (r.in_range === shopSize) return books(n);
  const span = r.cheapest_rank === r.dearest_rank ? `the ${ordinal(r.cheapest_rank)}` : `the ${ordinal(r.cheapest_rank)} to ${ordinal(r.dearest_rank)}`;
  return `${books(n)}, ${n === r.in_range ? "" : "within "}${span} cheapest in the shop`;
}

/** The X-ray title for a browse that used the price tree. */
export function runTitle(sort: Sort, n: number, range: string, narrowed: boolean): string {
  if (sort === "price_asc" || sort === "price_desc") return `Sorted ${books(n)} by price${narrowed ? `, ${range}` : ""}`;
  return `Kept ${books(n)} priced ${range}`;
}
