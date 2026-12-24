// The lines below the search box: what they are, and how many of them the window has room for.
import type { Suggestions } from "../engine/types";
import { department } from "../shop/catalogue";
import { money } from "../shop/format";

export interface Option { key: string; to: string; kind: "category" | "product" | "search"; label: string; sub?: string; photo?: Suggestions["cards"][number] }

/** Kinds of products first, then products, then other searches. */
export const optionsOf = (found: Suggestions): Option[] => [
  ...found.categories.slice(0, 3).map((c): Option => ({ key: `c${c.category}`, to: c.category ? `/d/${c.department}/${c.category}` : `/d/${c.department}`, kind: "category", label: c.name, sub: `in ${department(c.department)?.short ?? ""}, ${c.count}` })),
  ...found.cards.slice(0, 4).map((p): Option => ({ key: `p${p.item}`, to: `/p/${p.slug}`, kind: "product", label: p.name, sub: `${p.price_from ? "from " : ""}${money(p.price)}`, photo: p })),
  ...found.searches.slice(0, 3).map((s): Option => ({ key: `s${s}`, to: `/search?q=${encodeURIComponent(s)}`, kind: "search", label: s })),
];

/** Heights of a line in rem, the same as in the style of the search box. */
const LINE = { category: 2.75, product: 3.75, search: 2.75 };
/** The first options that fit into `room` rem, so that the last one is never cut. Three always show. */
export function thatFit(options: Option[], room: number): Option[] {
  let left = room;
  return options.filter((o, i) => (left -= LINE[o.kind]) >= 0 || i < 3);
}
