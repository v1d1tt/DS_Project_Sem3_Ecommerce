import type { Card } from "../engine/types";
import { large, pick, plain, product, small } from "../workbench/samples";
import { states } from "../workbench/states";
import NextTo from "./NextTo.vue";

const state = async (card: Card) => {
  const { detail } = await product(card);
  return { photo: detail.colours[0]!.photos.find((p) => p.kind === "main" && p.mm)!, size: detail.size, name: card.name, category: card.category, $height: 420 };
};

export default states(NextTo, "The product next to something everybody knows.", {
  "a small thing": await state(small),
  "a middle thing": await state(plain),
  "a large thing": await state(large),
  "a lamp for the ceiling": await state(pick((c) => c.category === "ceiling-lights" && c.size.h > 1500)),
});
