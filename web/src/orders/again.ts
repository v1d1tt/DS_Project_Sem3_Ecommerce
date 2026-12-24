// 'Buy it again': puts everything from an order in the cart and goes there.
import { useRouter } from "vue-router";
import { act } from "../shop/say";

export function useAgain() {
  const router = useRouter();
  /** A double click must not put everything in the cart twice. */
  let busy = false;
  return async (number: string) => {
    if (busy) return;
    busy = true;
    if (await act({ type: "reorder", number }, "The same things are in your cart.", "undo")) await router.push("/cart");
    busy = false;
  };
}
