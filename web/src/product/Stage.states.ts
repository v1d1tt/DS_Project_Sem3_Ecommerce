import type { Photo } from "../engine/types";
import { cards, large, plain, product } from "../workbench/samples";
import { states } from "../workbench/states";
import Stage from "./Stage.vue";

const state = async (card: typeof plain, kind: string) => {
  const { detail } = await product(card);
  const colour = detail.colours[0]!;
  return { photo: colour.photos.find((p: Photo) => p.kind === kind)!, size: detail.size, sides: colour.sides, alt: card.name, $height: 440 };
};
/** The first popular product that has a photo of this kind. */
const withKind = async (kind: string) => {
  for (const card of cards) if ((await product(card)).detail.colours[0]!.photos.some((p) => p.kind === kind)) return state(card, kind);
  return state(plain, "main");
};
const main = await state(plain, "main");

export default states(Stage, "One photo of the product page, with rods along its true sides.", {
  "main": main,
  "large thing": await state(large, "main"),
  "scale bar only": { ...main, sides: { across: null, up: null } },
  "second view": await withKind("angle"),
  "detail": await withKind("detail"),
  "in a room": await withKind("scene"),
});
