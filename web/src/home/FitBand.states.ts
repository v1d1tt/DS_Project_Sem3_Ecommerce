import { START_SPACE } from "../shop/query";
import { browse } from "../workbench/samples";
import { states } from "../workbench/states";
import FitBand from "./FitBand.vue";

const found = await browse((q) => { q.filters.fits = START_SPACE; q.sort = "large-first"; });

// A space that you typed in the store takes the place of these.
export default states(FitBand, "Type the size of a free space and see products stand in it.", {
  "a free wall": { first: { space: START_SPACE, total: found.total, cards: found.cards }, $ground: "bench-bleed" },
  "one product fits": { first: { space: START_SPACE, total: 1, cards: found.cards.slice(0, 1) }, $ground: "bench-bleed" },
  "nothing fits": { first: { space: { w: 60, d: 60, h: 60 }, total: 0, cards: [] }, $ground: "bench-bleed" },
});
