// Everything that limits a list right now, as words. Each chip knows how to take its limit away.
import type { Facet, Listing, Query, Range, Reading, Space } from "../engine/types";
import { classText, length, money, volume, weight } from "../shop/format";
import { SORTS } from "../shop/query";

export type Edit = (q: Query) => void;
export interface Chip { key: string; text: string; off: Edit }

const LISTS = new Set(["category", "maker", "colour", "material"]);
type ListKey = "category" | "maker" | "colour" | "material";

export const toggle = <T>(list: T[], value: T): T[] => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
/** The first part of 60.00 dollars is enough for a limit. */
export const dollars = (cents: number) => money(cents).replace(/\.00$/, "");

export function amount(n: number, unit: Facet["unit"]): string {
  if (unit === "cents") return dollars(n);
  if (unit === "mm") return length(n);
  if (unit === "g") return weight(n);
  if (unit === "ml") return volume(n / 1000);
  return String(n);
}

/** Up to 60, 20 and up, 20 to 60. */
export function between(from: number | null, to: number | null, unit: Facet["unit"]): string {
  if (from === null) return `up to ${amount(to!, unit)}`;
  if (to === null) return `${amount(from, unit)} and up`;
  return `${amount(from, unit)} to ${amount(to, unit)}`;
}

export function spaceText(s: Space): string {
  const sides = (["w", "d", "h"] as const).filter((k) => s[k] !== null).map((k) => `${k.toUpperCase()} ${length(s[k]!)}`);
  return sides.join(" × ");
}

/** Turns one value of a facet on or off. */
export function flip(facet: Facet, id: string): Edit {
  return (q) => {
    const f = q.filters;
    if (LISTS.has(facet.id)) f[facet.id as ListKey] = toggle(f[facet.id as ListKey], id);
    else if (facet.id === "size_class") f.size_class = toggle(f.size_class, Number(id));
    else if (facet.id === "rating") f.rating = f.rating === Number(id) ? null : Number(id);
    else if (facet.id === "sale" || facet.id === "in_stock" || facet.id === "is_new") f[facet.id] = !f[facet.id];
    else f.attributes[facet.id] = toggle(f.attributes[facet.id] ?? [], id);
  };
}

/** Sets the limits of a facet with a range. */
export function limit(facet: Facet, from: number | null, to: number | null): Edit {
  return (q) => {
    const open = from === null && to === null;
    if (facet.id === "price") q.filters.price = open ? null : { from, to };
    else if (open) delete q.filters.attributes[facet.id];
    else q.filters.attributes[facet.id] = [`${from ?? ""}..${to ?? ""}`];
  };
}

function fromReading(r: Reading): string {
  const text = (unit: Facet["unit"]) => between(r.label_from, r.label_to, unit);
  if (r.kind === "price") return text("cents");
  if (r.kind === "width") return `${text("mm")} wide`;
  if (r.kind === "depth") return `${text("mm")} deep`;
  if (r.kind === "height") return `${text("mm")} high`;
  if (r.kind === "length") return `${text("mm")} long`;
  if (r.kind === "sale") return "on offer";
  if (r.kind === "sort") return (SORTS.find((s) => s.id === r.value)?.name ?? r.phrase).toLowerCase();
  if (r.kind === "for") return `for ${r.value}`;
  return r.value ?? r.phrase;
}

/** `fixed` names the facets that the address path sets. They are part of the page, not a limit of the shopper. */
export function chipsOf(query: Query, listing: Listing, fixed: Set<string>): Chip[] {
  const out: Chip[] = listing.readings.map((r) => ({ key: `text-${r.phrase}`, text: fromReading(r), off: (q) => { q.text = r.without; } }));
  for (const facet of listing.facets) {
    if (fixed.has(facet.id)) continue;
    const r = facet.range;
    if (r && (r.from !== null || r.to !== null)) out.push({ key: facet.id, text: facet.id === "price" ? between(r.from, r.to, facet.unit) : `${facet.name} ${between(r.from, r.to, facet.unit)}`, off: limit(facet, null, null) });
    for (const v of facet.values) if (v.on) {
      const plain = LISTS.has(facet.id) || facet.kind === "flag" || /[a-z]{3}/i.test(v.name);
      out.push({ key: `${facet.id}-${v.id}`, text: facet.id === "size_class" ? classText(Number(v.id)) : facet.id === "rating" ? `${v.name.split(" ")[0]} stars and up` : plain ? v.name : `${facet.name} ${v.name}`, off: flip(facet, v.id) });
    }
  }
  const sides: [keyof Pick<Query["filters"], "width" | "depth" | "height">, string][] = [["width", "wide"], ["depth", "deep"], ["height", "high"]];
  for (const [key, word] of sides) {
    const r: Range | null = query.filters[key];
    if (r && (r.from !== null || r.to !== null)) out.push({ key, text: `${between(r.from, r.to, "mm")} ${word}`, off: (q) => { q.filters[key] = null; } });
  }
  if (query.filters.fits && spaceText(query.filters.fits)) out.push({ key: "fits", text: `fits ${spaceText(query.filters.fits)}`, off: (q) => { q.filters.fits = null; } });
  // A limit in the text and the same limit as a filter are one thing for the shopper.
  return out.filter((c, i) => out.findIndex((x) => x.text.toLowerCase() === c.text.toLowerCase()) === i).map((c) => ({ ...c, text: c.text[0]!.toUpperCase() + c.text.slice(1) }));
}
