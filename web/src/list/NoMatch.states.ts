import type { Query } from "../engine/types";
import { browse, query } from "../workbench/samples";
import { states } from "../workbench/states";
import NoMatch from "./NoMatch.vue";

const state = async (change: (q: Query) => void) => ({ page: { query: query(change), listing: await browse(change), place: {} } });

export default states(NoMatch, "Nothing fits all limits: which one is in the way, and what comes close.", {
  "a limit in the way": await state((q) => { q.text = "lamp"; q.filters.price = { from: null, to: 100 }; }),
  "two limits": await state((q) => { q.filters.colour = ["red"]; q.filters.price = { from: null, to: 100 }; q.filters.fits = { w: 50, d: 50, h: 50 }; }),
  "no such word": await state((q) => { q.text = "qzxvbn"; }),
});
