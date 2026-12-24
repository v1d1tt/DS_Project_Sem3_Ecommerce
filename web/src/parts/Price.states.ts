import { states } from "../workbench/states";
import Price from "./Price.vue";

export default states(Price, "A price, with the old price when there is an offer.", {
  "plain": { price: 4900, was: null, $width: 220 },
  "lower price": { price: 3900, was: 4900, $width: 220 },
  "from": { price: 4900, was: null, from: true, $width: 220 },
  "from, lower": { price: 3900, was: 4900, from: true, $width: 220 },
  "large": { price: 129900, was: null, big: true, $width: 220 },
  "large, lower, from": { price: 1299900, was: 1599900, from: true, big: true, $width: 220 },
  "free": { price: 0, was: null, $width: 220 },
});
