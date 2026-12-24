import { states } from "../workbench/states";
import GrowRod from "./GrowRod.vue";

export default states(GrowRod, "A rod that shows how far something is.", {
  "nothing yet": { part: 0, label: "Step 0 of 5" },
  "one fifth": { part: 0.2, label: "Step 1 of 5" },
  "more than half": { part: 0.6, label: "Step 3 of 5" },
  "complete": { part: 1, label: "Step 5 of 5" },
  "one colour for all the way": { part: 0.4, rod: 10, label: "Step 2 of 5" },
  "lightest colour": { part: 0.6, rod: 1, label: "Step 3 of 5" },
});
