import { longName, manyColours, onSale, pick, plain, sized, tall, wide } from "../workbench/samples";
import { states } from "../workbench/states";
import type { Card, Stock } from "../engine/types";
import ProductCard from "./ProductCard.vue";

const all = (card: Card, stock: Stock): Card => ({ ...card, colours: card.colours.map((c) => ({ ...c, stock })) });
const card = (c: Card) => ({ card: c, $width: 264 });

export default states(ProductCard, "A product in a list: photo, size, name, price and colours.", {
  "in stock": card(plain),
  "lower price": card(onSale),
  "new": card({ ...plain, is_new: true }),
  "sold out": card(all(onSale, "out")),
  "sizes to choose": card(sized),
  "no reviews": card({ ...plain, rating: 0, reviews: 0 }),
  "one colour": card(pick((c) => c.colours.length === 1)),
  "most colours": card(manyColours),
  "longest name": card(longName),
  "very long name": card({ ...longName, name: `${longName.name} with an extra long description of the material and the colour` }),
  "tall product": card(tall),
  "wide product": card(wide),
  "heading level 2": { card: plain, level: 2, $width: 264 },
});
