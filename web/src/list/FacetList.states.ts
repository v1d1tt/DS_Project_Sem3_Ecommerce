import type { Facet } from "../engine/types";
import { browse } from "../workbench/samples";
import { states } from "../workbench/states";
import FacetList from "./FacetList.vue";

const { facets } = await browse();
const limited = (await browse((q) => { q.filters.colour = ["red"]; q.filters.size_class = [1]; })).facets;
const of = (id: string, list: Facet[] = facets) => list.find((f) => f.id === id)!;

const flip = (p: { facet: Facet }, id: string) => ({ facet: { ...p.facet, values: p.facet.values.map((v) => (v.id === id ? { ...v, on: !v.on } : v)) } });
const state = (facet: Facet) => ({ facet, $on: { flip }, $width: 300 });

export default states(FacetList, "Values to tick, each with the number of products.", {
  "long list": state(of("maker")),
  "colours": state(of("colour")),
  "sizes": state(of("size_class")),
  "ratings": state(of("rating")),
  "chosen, and some with none": state(of("size_class", limited)),
  "colour chosen": state(of("colour", limited)),
});
