import type { Query } from "../engine/types";
import { departments } from "../shop/catalogue";
import { browse, query } from "../workbench/samples";
import { states } from "../workbench/states";
import ListHead from "./ListHead.vue";

const d = departments[0]!;
const state = async (name: string, change: (q: Query) => void = () => {}, place: { department?: string; category?: string } = {}) =>
  ({ page: { query: query(change), listing: await browse(change), place }, name, $ground: "bench-bleed" });

export default states(ListHead, "The head of a list of products.", {
  "all products": await state("search"),
  "a search": await state("search", (q) => { q.text = "lamp"; }),
  "a long search": await state("search", (q) => { q.text = "a very comfortable reading chair for a small blue room"; }),
  "deals": await state("deals", (q) => { q.filters.sale = true; }),
  "a department": await state("department", (q) => { q.department = d.id; }, { department: d.id }),
  "a category": await state("category", (q) => { q.filters.category = [d.categories[0]!.id]; }, { department: d.id, category: d.categories[0]!.id }),
});
