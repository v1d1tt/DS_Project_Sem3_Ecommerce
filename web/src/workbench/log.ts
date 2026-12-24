// The line under a state. An event, a change of the shop and a link that the component follows show there.
import { engine } from "../shop/store";

let last: { write: (text: string) => void; at: number } | undefined;
export const touch = (write: (text: string) => void) => { last = { write, at: Date.now() }; };
/** A click or a key outside every state. Each state says touch after this. */
export const forget = () => { last = undefined; };
/** True when a click or a key in a state is what happens now. */
export const fromState = () => last !== undefined && Date.now() - last.at < 500;
export const note = (text: string) => last?.write(text);
export const show = (value: unknown) => (typeof value === "function" ? "a function" : typeof value === "object" && value ? JSON.stringify(value) : String(value)).slice(0, 60);

let watching = false;
/** Writes down each change that a component makes to the real shop. */
export async function watchShop() {
  const client = await engine();
  if (watching) return;
  watching = true;
  const { apply } = client;
  client.apply = (event) => {
    const { type, ...rest } = event;
    note(`${type}: ${Object.values(rest).map(show).join(", ")}`);
    return apply(event);
  };
}
