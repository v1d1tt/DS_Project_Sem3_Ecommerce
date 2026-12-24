import { START_SPACE } from "../shop/query";
import { states } from "../workbench/states";
import SpaceFields from "./SpaceFields.vue";

export default states(SpaceFields, "Width, depth and height of a free space.", {
  "empty": { modelValue: { w: null, d: null, h: null }, $width: 420 },
  "filled": { modelValue: START_SPACE, $width: 420 },
  "largest numbers": { modelValue: { w: 99_999, d: 99_999, h: 99_999 }, $width: 420 },
  "on a rod": { modelValue: { w: 800, d: null, h: 2000 }, dark: true, $ground: "rod-6 on-dark", $width: 420 },
});
