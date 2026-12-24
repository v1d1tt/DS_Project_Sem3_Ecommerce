import { states } from "../workbench/states";
import Logo from "./Logo.vue";

export default states(Logo, "The mark and the name of the store.", {
  "on white": { $width: 260 },
  "on dark": { $ground: "rod-7 on-dark", $width: 260 },
});
