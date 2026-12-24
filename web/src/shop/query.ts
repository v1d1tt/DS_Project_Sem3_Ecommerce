// The address holds the whole search: /search?q=lamp&colour=red,blue&width=-900&sort=price-up
import type { LocationQuery, LocationQueryRaw } from "vue-router";
import type { Filters, Query, Range, Sort, Space } from "../engine/types";

export const PER_PAGE = 24;
export const SORTS: { id: Sort; name: string }[] = [
  { id: "best", name: "Best match" },
  { id: "popular", name: "Most popular" },
  { id: "price-up", name: "Price, low to high" },
  { id: "price-down", name: "Price, high to low" },
  { id: "rating", name: "Best rated" },
  { id: "newest", name: "Newest" },
  { id: "small-first", name: "Smallest first" },
  { id: "large-first", name: "Largest first" },
];

/** The space that the drawings start with: a free wall next to a door. */
export const START_SPACE: Space = { w: 1800, d: 500, h: 1900 };

export const noFilters = (): Filters => ({
  category: [], maker: [], colour: [], material: [], size_class: [],
  price: null, width: null, depth: null, height: null, fits: null,
  rating: null, sale: false, in_stock: false, is_new: false, attributes: {},
});

const one = (v: LocationQuery[string] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const list = (v: LocationQuery[string] | undefined) => one(v).split(",").filter(Boolean);
const whole = (text: string) => (/^\d{1,9}$/.test(text) ? Number(text) : null);
const range = (v: LocationQuery[string] | undefined): Range | null => {
  const [from, to] = one(v).split("-").map(whole);
  if ((from ?? null) === null && (to ?? null) === null) return null;
  return from != null && to != null && from > to ? { from: to, to: from } : { from: from ?? null, to: to ?? null };
};
/** One side of a space in mm. A side of 0 is an open side, as in the fields. */
export const MOST_SPACE = 99_999;
const side = (text: string) => { const n = whole(text); return n ? Math.min(n, MOST_SPACE) : null; };

/** Reads an address. Anything that makes no sense is ignored, so an old or broken link still gives a page. */
export function readQuery(q: LocationQuery, place: { department?: string; category?: string } = {}): Query {
  const f = noFilters();
  f.category = place.category ? [place.category] : list(q.category);
  for (const key of ["maker", "colour", "material"] as const) f[key] = list(q[key]);
  f.size_class = list(q.size).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 10);
  for (const key of ["price", "width", "depth", "height"] as const) f[key] = range(q[key]);
  const fits = one(q.fits).split("x");
  if (fits.length === 3 && fits.some(side)) f.fits = { w: side(fits[0]!), d: side(fits[1]!), h: side(fits[2]!) };
  f.rating = whole(one(q.rating));
  f.sale = one(q.sale) === "1";
  f.in_stock = one(q.stock) === "1";
  f.is_new = one(q.new) === "1";
  for (const [key, value] of Object.entries(q)) if (key.startsWith("a.")) f.attributes[key.slice(2)] = one(value).split(",").filter(Boolean);
  const sort = one(q.sort);
  return {
    text: one(q.q).slice(0, 120),
    department: place.department ?? (one(q.in) || null),
    filters: f,
    sort: SORTS.some((s) => s.id === sort) ? (sort as Sort) : "best",
    page: Math.max(1, whole(one(q.page)) ?? 1),
    per_page: PER_PAGE,
  };
}

const span = (r: Range | null) => (r && (r.from !== null || r.to !== null) ? `${r.from ?? ""}-${r.to ?? ""}` : undefined);
const join = (v: (string | number)[]) => (v.length ? v.join(",") : undefined);

/** Writes an address. Only what differs from the start is in it. */
export function writeQuery(query: Query, place: { department?: string; category?: string } = {}): LocationQueryRaw {
  const f = query.filters;
  const out: LocationQueryRaw = {
    q: query.text || undefined,
    in: place.department ? undefined : (query.department ?? undefined),
    category: place.category ? undefined : join(f.category),
    maker: join(f.maker), colour: join(f.colour), material: join(f.material), size: join(f.size_class),
    price: span(f.price), width: span(f.width), depth: span(f.depth), height: span(f.height),
    fits: f.fits && (f.fits.w ?? f.fits.d ?? f.fits.h) !== null ? `${f.fits.w ?? ""}x${f.fits.d ?? ""}x${f.fits.h ?? ""}` : undefined,
    rating: f.rating ?? undefined,
    sale: f.sale ? 1 : undefined, stock: f.in_stock ? 1 : undefined, new: f.is_new ? 1 : undefined,
    sort: query.sort === "best" ? undefined : query.sort,
    page: query.page > 1 ? query.page : undefined,
  };
  for (const [id, values] of Object.entries(f.attributes)) if (values.length) out[`a.${id}`] = values.join(",");
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}
