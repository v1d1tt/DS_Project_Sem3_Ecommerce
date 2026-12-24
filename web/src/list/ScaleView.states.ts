import { cards, large, small, tall } from "../workbench/samples";
import { states } from "../workbench/states";
import ScaleView from "./ScaleView.vue";

export default states(ScaleView, "Products on shelves at one scale.", {
  "mixed sizes": { cards: cards.slice(0, 14) },
  "small things": { cards: cards.filter((c) => c.size_class <= 2).slice(0, 8) },
  "large things": { cards: cards.filter((c) => c.size_class === 10).slice(0, 4) },
  "a ring next to a sofa": { cards: [small, large, tall] },
  "one": { cards: [small] },
});
