import type { Facet } from "../engine/types";
import { browse } from "../workbench/samples";
import { states } from "../workbench/states";
import FacetRange from "./FacetRange.vue";

const { facets } = await browse();
const price = facets.find((f) => f.id === "price")!;
const other = facets.find((f) => f.kind === "range" && f.unit === "mm") ?? price;

const pick = (p: { facet: Facet }, from: number | null, to: number | null) => ({ facet: { ...p.facet, range: { ...p.facet.range!, from, to } } });
const state = (facet: Facet, from: number | null = null, to: number | null = null) => ({ facet: { ...facet, range: { ...facet.range!, from, to } }, $on: { pick }, $width: 300 });

export default states(FacetRange, "A range with two handles and two fields.", {
  "price": state(price),
  "price with limits": state(price, 2000, 10_000),
  "limit outside all products": state(price, null, price.range!.max * 2),
  "a measure": state(other),
});
