import { cart, largeCart, promoCart } from "../workbench/samples";
import { states } from "../workbench/states";
import Sums from "./Sums.vue";

export default states(Sums, "The sums of a cart or of an order.", {
  "lower prices": { sums: cart, delivery: "Standard", $width: 360 },
  "with a code": { sums: promoCart, delivery: "Standard", $width: 360 },
  "free delivery": { sums: { ...largeCart, delivery_price: 0, total: largeCart.subtotal }, delivery: "Two-person delivery", $width: 360 },
  "large numbers": { sums: { list_total: 123_456_700, subtotal: 99_999_900, promo: { code: "FIRSTINCH", amount: 9_999_990 }, delivery_price: 4900, total: 90_004_810 }, delivery: "Two-person delivery", $width: 360 },
});
