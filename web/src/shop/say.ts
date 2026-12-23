// Short messages at the bottom of the screen. A message can offer one action, for example Undo.
import { ref } from "vue";
import { apply } from "./store";
import type { Event, Shop } from "../engine/types";

export interface Message { id: number; text: string; tone: "plain" | "bad"; action?: { name: string; run: () => void } }
export const messages = ref<Message[]>([]);
let next = 1;

export const dismiss = (id: number) => { messages.value = messages.value.filter((m) => m.id !== id); };

export function say(text: string, action?: Message["action"], tone: Message["tone"] = "plain") {
  const id = next++;
  messages.value = [...messages.value.slice(-1), action ? { id, text, tone, action } : { id, text, tone }];
  fade(id, action ? 8000 : 5000);
}
/** A message stays while someone points at it or has the focus in it. */
let held = false;
export const hold = (on: boolean) => { held = on; };
function fade(id: number, ms: number) {
  setTimeout(() => { if (held) fade(id, 2000); else dismiss(id); }, ms);
}

/** Runs a change, tells the shopper what happened, and offers to take it back when that is possible. */
export async function act(event: Event, done?: string, back?: Event | "undo"): Promise<Shop | null> {
  try {
    const next = await apply(event);
    const notice = next.cart.notices[0];
    if (done) say(notice ? `${done} ${notice}` : done, back ? { name: "Undo", run: () => void act(back === "undo" ? { type: "undo" } : back) } : undefined);
    return next;
  } catch (error) {
    say(error instanceof Error ? error.message : "That did not work. Try again.", undefined, "bad");
    return null;
  }
}
