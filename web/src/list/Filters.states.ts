import type { Query } from "../engine/types";
import { browse, query } from "../workbench/samples";
import { states } from "../workbench/states";
import type { Edit } from "./chips";
import Filters from "./Filters.vue";

const edit = async (p: { query: Query }, change: Edit) => {
  const next = structuredClone(p.query);
  change(next);
  return { query: next, facets: (await browse((q) => Object.assign(q, next))).facets };
};
const state = async (change: (q: Query) => void, fixed: string[] = []) => ({ query: query(change), facets: (await browse(change)).facets, fixed: new Set(fixed), $on: { edit }, $width: 300 });

export default states(Filters, "All the filters of a list.", {
  "all products": await state(() => {}),
  "with choices": await state((q) => { q.filters.sale = true; q.filters.colour = ["blue"]; q.filters.price = { from: null, to: 20_000 }; }),
  "in a category": await state((q) => { q.filters.category = ["floor-lamps"]; }, ["category"]),
  "with a space": await state((q) => { q.filters.fits = { w: 800, d: 500, h: null }; }),
});
