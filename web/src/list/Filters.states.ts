import type { Query } from "../engine/types";
import { browse, query } from "../workbench/samples";
import { states } from "../workbench/states";
import type { Edit } from "./chips";
import Filters from "./Filters.vue";

const list = async (query: Query) => {
  const { facets, readings } = await browse((q) => Object.assign(q, query));
  return { query, facets, readings };
};
const edit = (p: { query: Query }, change: Edit) => {
  const next = structuredClone(p.query);
  change(next);
  return list(next);
};
const state = async (change: (q: Query) => void, fixed: string[] = []) => ({ ...(await list(query(change))), fixed: new Set(fixed), $on: { edit }, $width: 300 });

export default states(Filters, "All the filters of a list.", {
  "all products": await state(() => {}),
  "with choices": await state((q) => { q.filters.sale = true; q.filters.colour = ["blue"]; q.filters.price = { from: null, to: 20_000 }; }),
  "in a category": await state((q) => { q.filters.category = ["floor-lamps"]; }, ["category"]),
  "with limits from the search words": await state((q) => { q.text = "red lamp under $100"; }),
  "with a space": await state((q) => { q.filters.fits = { w: 800, d: 500, h: null }; }),
});
