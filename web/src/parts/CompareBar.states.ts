import { large, plain, small } from "../workbench/samples";
import { states } from "../workbench/states";
import { act } from "../shop/say";
import CompareBar from "./CompareBar.vue";

const add = (item: number) => () => void act({ type: "compare", item, on: true });

// The bar shows the comparison of this browser, so the buttons change the real one.
export default states(CompareBar, "What the shopper wants to compare, at the lower edge of a list.", {
  "from your comparison": {
    $route: "/search", $ground: "bench-bleed",
    $act: { "Add a small thing": add(small.item), "Add a large thing": add(large.item), "Add one more": add(plain.item), "Clear": () => void act({ type: "no-compare" }) },
  },
});
