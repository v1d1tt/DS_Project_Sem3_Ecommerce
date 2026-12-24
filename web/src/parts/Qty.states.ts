import { states } from "../workbench/states";
import Qty from "./Qty.vue";

const change = (_: unknown, value: number) => ({ value });

export default states(Qty, "Choose how many of a thing.", {
  "one": { value: 1, max: 20, label: "How many", $on: { change }, $width: 200 },
  "in between": { value: 3, max: 20, label: "How many", $on: { change }, $width: 200 },
  "at the limit": { value: 20, max: 20, label: "How many", $on: { change }, $width: 200 },
  "only one left": { value: 1, max: 1, label: "How many", $on: { change }, $width: 200 },
});
