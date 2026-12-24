import { START_SPACE } from "../shop/query";
import { browse } from "../workbench/samples";
import { states } from "../workbench/states";
import SpaceDrawing from "./SpaceDrawing.vue";

const { cards } = await browse((q) => { q.filters.fits = START_SPACE; q.sort = "large-first"; });
const look = { $ground: "rod-6 on-dark bench-fill", $height: 320 };

export default states(SpaceDrawing, "A free space from the front, with products in it at one scale.", {
  "chosen by the drawing": { space: START_SPACE, cards, ...look },
  "with things put in": { space: START_SPACE, cards, picked: cards.slice(0, 2), ...look },
  "one thing, much space left": { space: START_SPACE, cards, picked: cards.slice(-1), ...look },
  "nothing fits": { space: { w: 60, d: 60, h: 60 }, cards: [], ...look },
  "no side typed": { space: { w: null, d: null, h: null }, cards, ...look },
  "very wide and low": { space: { w: 5000, d: 500, h: 600 }, cards, ...look },
});
