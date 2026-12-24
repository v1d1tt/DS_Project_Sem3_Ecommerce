import { states } from "../workbench/states";
import Yardstick from "./Yardstick.vue";

export default states(Yardstick, "The measuring stick beside a shelf.", {
  "60 mm": { high: 60, scale: 4, $width: 120 },
  "300 mm": { high: 300, scale: 1, $width: 120 },
  "820 mm": { high: 820, scale: 0.4, $width: 120 },
  "2400 mm": { high: 2400, scale: 0.14, $width: 120 },
  "very small on the screen": { high: 2000, scale: 0.02, $width: 120 },
});
