import { departments } from "../shop/catalogue";
import { act } from "../shop/say";
import { engine, plain } from "../workbench/samples";
import { states } from "../workbench/states";
import SiteHeader from "./SiteHeader.vue";

const { sku } = (await engine.choices(plain.item)).find((c) => c.left > 0)!;
// The header shows the cart and the saved items of this browser, so the buttons change the real ones.
const change = {
  "Put a thing in your cart": () => void act({ type: "add", sku, qty: 1 }),
  "Save a thing": () => void act({ type: "save", item: plain.item, on: true }),
};

export default states(SiteHeader, "The head of every page: menu, search, cart and departments.", {
  "on the home page": { $route: "/", $act: change, $ground: "bench-bleed" },
  "in a department": { $route: `/d/${departments[0]!.id}`, $ground: "bench-bleed" },
});
