import { states } from "../workbench/states";
import ViewSwitch from "./ViewSwitch.vue";

export default states(ViewSwitch, "The choice between photos and one scale.", {
  "photos": { scaled: false, $on: { pick: (_, scaled: boolean) => ({ scaled }) } },
  "to scale": { scaled: true, $on: { pick: (_, scaled: boolean) => ({ scaled }) } },
});
