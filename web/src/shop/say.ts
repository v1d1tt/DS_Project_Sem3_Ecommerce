// Short messages at the edge of the screen. A message can offer the way to the cart and one action, for example Undo.
import { ref, watch } from "vue";
import { apply, shop } from "./store";
import type { Event, Shop } from "../engine/types";

export interface Message { id: number; text: string; tone: "plain" | "bad"; /** Something came into the cart, so the next step is to go there. */ added?: boolean; action?: { name: string; run: () => void; /** The cart that the action takes back. */ cart?: string } }
export const messages = ref<Message[]>([]);
let next = 1;

export const dismiss = (id: number) => { messages.value = messages.value.filter((m) => m.id !== id); };

export function say(text: string, action?: Message["action"], tone: Message["tone"] = "plain", added = false) {
  const id = next++;
  messages.value = [...messages.value.slice(-1), { id, text, tone, added, ...(action && { action }) }];
  fade(id, action || added ? 8000 : 5000);
}
/** A message stays while someone points at it or has the focus in it. */
let held = false;
export const hold = (on: boolean) => { held = on; };
function fade(id: number, ms: number) {
  setTimeout(() => { if (held) fade(id, 2000); else dismiss(id); }, ms);
}

/** What an undo of the cart would change. */
const cartOf = ({ cart }: Shop) => JSON.stringify([cart.undo, cart.promo?.code, ...[...cart.lines, ...cart.later].map((l) => [l.sku, l.qty])]);
/** The button that takes back the last change of the cart. */
export const undo = (after: Shop) => ({ name: "Undo", cart: cartOf(after), run: () => void act({ type: "undo" }) });
// The next change of the cart makes an older 'Undo' wrong: it would take back the newer change.
watch(shop, (now) => {
  if (messages.value.some((m) => m.action?.cart)) messages.value = messages.value.filter((m) => !m.action?.cart || (now && m.action.cart === cartOf(now)));
});

/** Runs a change, tells the shopper what happened, and offers to take it back when that is possible. */
export async function act(event: Event, done?: string, back?: Event | "undo"): Promise<Shop | null> {
  try {
    const next = await apply(event);
    const notice = next.cart.notices[0];
    if (done) say(notice ? `${done} ${notice}` : done, back === "undo" ? undo(next) : back && { name: "Undo", run: () => void act(back) }, "plain", event.type === "add");
    return next;
  } catch (error) {
    say(error instanceof Error ? error.message : "That did not work. Try again.", undefined, "bad");
    return null;
  }
}
