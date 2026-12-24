// 'Buy it again': puts everything from an order in the cart and goes there. With nothing else in the
// cart, nothing missing and the address known, it goes on to the checkout, which shows all of it and the total.
import { useRouter } from "vue-router";
import { problemsOf } from "../cart/address";
import { buyer } from "../shop/prefs";
import { act } from "../shop/say";
import { shop } from "../shop/store";

export function useAgain() {
  const router = useRouter();
  /** A double click must not put everything in the cart twice. */
  let busy = false;
  return async (number: string) => {
    if (busy) return;
    busy = true;
    const alone = shop.value?.cart.lines.length === 0;
    const next = await act({ type: "reorder", number }, "The same things are in your cart.", "undo");
    const ready = alone && next && !next.cart.notices.length && !Object.keys(problemsOf(buyer.value)).length;
    if (next) await router.push(ready ? "/checkout" : "/cart");
    busy = false;
  };
}
