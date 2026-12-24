// The deals for the shelf on the home page.
import type { Card } from "../engine/types";
import { longest } from "../shop/format";

/** One product of each size class, the largest six, so that the shelf goes from a sofa to a sandal. The first card of a class wins. */
export const mixed = (cards: Card[]): Card[] =>
  cards.filter((c, i) => cards.findIndex((x) => x.size_class === c.size_class) === i).sort((a, b) => longest(b.size) - longest(a.size)).slice(0, 6);
