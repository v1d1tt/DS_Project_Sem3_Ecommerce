import { cart, promoCart } from "../workbench/samples";
import { states } from "../workbench/states";
import PromoCode from "./PromoCode.vue";

const problem = `${promoCart.promo!.code} is only for a first order.`;

export default states(PromoCode, "A field for a code. It uses the codes of your own shop.", {
  "no code": { cart, $width: 420 },
  "problem, no code in use": { cart: { ...cart, promo_problem: problem }, $width: 420 },
  "code in use": { cart: promoCart, $width: 420 },
  "code in use, with a problem": { cart: { ...promoCart, promo_problem: problem }, $width: 420 },
});
