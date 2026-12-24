import type { Step } from "../engine/types";
import { orders } from "../workbench/samples";
import { states } from "../workbench/states";
import StepRod from "./StepRod.vue";
import { STEP_NAMES } from "./steps";

const all = Object.fromEntries((Object.keys(STEP_NAMES) as Step[]).map((step) => [STEP_NAMES[step].toLowerCase(), { order: orders[step] }]));

export default states(StepRod, "The way of an order as one rod.", {
  ...all,
  "small": { order: orders.sent, small: true, $width: 240 },
  "small, cancelled": { order: orders.cancelled, small: true, $width: 240 },
});
