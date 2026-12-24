import { largeCart, smallCart, smallThingsCart } from "../workbench/samples";
import { states } from "../workbench/states";
import { boxFor } from "./boxes";
import BoxDrawing from "./BoxDrawing.vue";

const state = (lines: typeof smallCart.lines) => ({ lines, box: boxFor(lines), $height: 240 });

export default states(BoxDrawing, "The things of an order and the box they go in.", {
  "one small thing": state(smallCart.lines),
  "several small things": state(smallThingsCart.lines),
  "too large for every box": state(largeCart.lines),
  "on the darkest rod": { ...state(smallThingsCart.lines), $ground: "rod-7" },
});
