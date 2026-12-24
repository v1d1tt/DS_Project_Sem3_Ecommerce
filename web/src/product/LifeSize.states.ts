import type { Card } from "../engine/types";
import { large, product, small } from "../workbench/samples";
import { states } from "../workbench/states";
import LifeSize from "./LifeSize.vue";

const state = async (card: Card) => {
  const { detail } = await product(card);
  return { photo: detail.colours[0]!.photos.find((p) => p.kind === "main" && p.mm)!, name: card.name, $height: 440 };
};

// The first visit asks for a bank card. "It matches" keeps the size of your screen.
export default states(LifeSize, "The photo as large as the real thing.", {
  "a small thing": await state(small),
  "a large thing": await state(large),
});
