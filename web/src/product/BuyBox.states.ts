import type { Card, Choice } from "../engine/types";
import { longName, onSale, plain, product, shoes, sized } from "../workbench/samples";
import { states } from "../workbench/states";
import BuyBox from "./BuyBox.vue";

const state = async (card: Card, change: (choices: Choice[]) => Choice[] = (c) => c, size: string | null = null) => {
  const found = await product(card);
  return {
    card, detail: found.detail, colour: card.colour, size, choices: change(found.choices), $width: 420,
    $on: {
      colour: (p: { card: Card }, id: string) => ({ colour: p.card.colours.findIndex((c) => c.id === id) }),
      size: (_: unknown, id: string) => ({ size: id }),
    },
  };
};
const left = (n: number) => (choices: Choice[]) => choices.map((c) => ({ ...c, left: n }));
const firstSize = async (card: Card) => (await product(card)).detail.sizes[0]!.id;
const shoeSize = await firstSize(shoes);
const out: Card = { ...plain, stock: "out", colours: plain.colours.map((c) => ({ ...c, stock: "out" })) };

export default states(BuyBox, "Choose a colour and a size, and put the thing in the cart. It uses your own cart.", {
  "one size": await state(plain),
  "lower price": await state(onSale),
  "size not chosen": await state(sized),
  "size chosen": await state(sized, undefined, await firstSize(sized)),
  "shoe sizes": await state(shoes),
  "shoe size sold out": await state(shoes, (all) => all.map((c) => (c.size === shoeSize ? { ...c, left: 0 } : c)), shoeSize),
  "only two left": await state(plain, left(2)),
  "sold out": await state(out, left(0)),
  "long name": await state(longName),
});
