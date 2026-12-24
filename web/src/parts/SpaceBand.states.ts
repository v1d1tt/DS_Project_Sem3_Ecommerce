import { h } from "vue";
import { START_SPACE } from "../shop/query";
import { browse } from "../workbench/samples";
import { states } from "../workbench/states";
import SpaceBand from "./SpaceBand.vue";

const { cards } = await browse((q) => { q.filters.fits = START_SPACE; q.sort = "large-first"; });
const ask = () => [h("h2", "Will it fit?"), h("p", "Measure the free space at home. We show only the things that go in.")];

export default states(SpaceBand, "The green band with a free space: the question and the drawing.", {
  "space with products": { space: START_SPACE, cards, $slot: ask, $ground: "bench-bleed" },
  "nothing fits": { space: { w: 60, d: 60, h: 60 }, cards: [], $slot: ask, $ground: "bench-bleed" },
});
