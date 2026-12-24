import { states } from "../workbench/states";
import SiteFooter from "./SiteFooter.vue";

export default states(SiteFooter, "The foot of every page.", {
  "as on every page": { $ground: "bench-bleed" },
});
