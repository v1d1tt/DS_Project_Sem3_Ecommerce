import { states } from "../workbench/states";
import CheckoutHeader from "./CheckoutHeader.vue";

export default states(CheckoutHeader, "The head of the checkout: the logo, the way back and help.", {
  "on the checkout": { $route: "/checkout", $ground: "bench-bleed" },
});
