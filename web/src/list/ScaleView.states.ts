import { cards, large, small, tall } from "../workbench/samples";
import { states } from "../workbench/states";
import ScaleView from "./ScaleView.vue";

export default states(ScaleView, "Products on shelves at one scale.", {
  "mixed sizes": { cards: cards.slice(0, 14) },
  "small things": { cards: cards.filter((c) => c.size_class <= 2).slice(0, 8) },
  "large things": { cards: cards.filter((c) => c.size_class === 10).slice(0, 4) },
  "lamps on a ceiling": { cards: cards.filter((c) => c.category === "ceiling-lights") },
  "lamps that hang and lamps that stand": { cards: cards.filter((c) => c.department === "lighting").slice(0, 8) },
  "a ring next to a sofa": { cards: [small, large, tall] },
  "all on one shelf": { cards: cards.filter((c) => c.was).slice(0, 6), one: true },
  "one": { cards: [small] },
});
