import { largeCart, smallCart as cart } from "../workbench/samples";
import { states } from "../workbench/states";
import DeliveryChoices from "./DeliveryChoices.vue";

export default states(DeliveryChoices, "The ways to deliver a cart, with their days. A click changes your own shop.", {
  "parcel": { cart, $width: 420 },
  "large things, only one way": { cart: largeCart, $width: 420 },
  "free": { cart: { ...cart, delivery: cart.delivery.map((d) => (d.on ? { ...d, free: true, price: 0 } : d)) }, $width: 420 },
});
