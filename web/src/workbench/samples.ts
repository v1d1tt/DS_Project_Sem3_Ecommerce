// Real things for the states, from the catalogue through the engine. Nothing is copied here.
import { SAMPLE } from "../cart/address";
import type { Card, Order, Query, Step } from "../engine/types";
import { store } from "../shop/catalogue";
import { loadDetail } from "../shop/product";
import { readQuery } from "../shop/query";
import { engine } from "./sample-engine";

export const cards = await engine.popular(null, null, 500);
/** The first product that passes the test, the most popular first. */
export const pick = (test: (card: Card) => boolean): Card => cards.find(test) ?? cards[0]!;
/** The product with the highest score. */
export const most = (score: (card: Card) => number): Card => cards.reduce((best, card) => (score(card) > score(best) ? card : best));

/** A product of middle size with nothing special about it. */
export const plain = pick((c) => c.size_class >= 4 && c.size_class <= 7 && c.colours.length > 1 && !c.was && !c.is_new && c.sizes < 2 && c.reviews > 0 && c.stock === "in");
export const onSale = pick((c) => c.was !== null && !c.sizes);
export const sized = pick((c) => c.sizes > 1);
export const shoes = pick((c) => c.department === "shoes" && c.sizes > 1);
export const small = pick((c) => c.size_class <= 2);
export const large = pick((c) => c.size_class === 10 && c.category === "sofas");
export const longName = most((c) => c.name.length);
export const tall = most((c) => c.size.h / Math.max(c.size.w, c.size.d));
export const wide = most((c) => c.size.w / c.size.h);
export const manyColours = most((c) => c.colours.length);

export const query = (change: (q: Query) => void = () => {}): Query => {
  const q = readQuery({});
  change(q);
  return q;
};
export const browse = (change?: (q: Query) => void) => engine.browse(query(change));

/** A product with all that its page knows. */
export const product = async (card: Card) => ({ card, detail: await loadDetail(card.slug), choices: await engine.choices(card.item) });

const HOUR = 3_600_000;
const at = Date.now() - 8 * HOUR;

async function fill(items: [Card, number][]) {
  for (const [card, qty] of items) await engine.apply({ type: "add", sku: (await engine.choices(card.item)).find((c) => c.left >= qty)!.sku, qty });
}
/** A cart with these things in it, and nothing else. */
async function cartOf(items: [Card, number][]) {
  await engine.apply({ type: "empty" });
  await fill(items);
  return (await engine.shop()).cart;
}

export const largeCart = await cartOf([[large, 1]]);
export const smallCart = await cartOf([[small, 1]]);
export const smallThingsCart = await cartOf([[small, 2], [pick((c) => c.size_class === 4 && c.stock === "in" && !c.sizes), 1]]);
export const cart = await cartOf([[plain, 1], [onSale, 2], [sized, 1]]);
export const promoCart = (await engine.apply({ type: "promo", code: store.promos[0]!.code })).cart;
await engine.apply({ type: "no-promo" });

const { email, ...address } = SAMPLE;
async function place(): Promise<Order> {
  await cartOf([[plain, 1], [onSale, 2]]);
  return (await engine.apply({ type: "place", at, email, address, note: "Ring at the green door." })).orders[0]!;
}
const move = async (number: string, to: Step, hours: number) => (await engine.apply({ type: "step", number, to, at: at + hours * HOUR })).orders.find((o) => o.number === number)!;

/** The same order at each step of its way, and one that was cancelled. */
export const orders = { placed: await place() } as Record<Step, Order>;
for (const [i, step] of (["packed", "sent", "arriving", "delivered", "return-asked", "returned"] as const).entries()) orders[step] = await move(orders.placed.number, step, i + 1);
orders.cancelled = await move((await place()).number, "cancelled", 1);

export const desk = await engine.desk(at);
export { engine };
