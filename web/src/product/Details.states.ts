import { plain, product, shoes, sized } from "../workbench/samples";
import { states } from "../workbench/states";
import Details from "./Details.vue";

const one = await product(plain);
const shoe = await product(shoes);
const many = await product(sized);

export default states(Details, "Text, measures and material of a product.", {
  "one size": { card: one.card, detail: one.detail, size: null },
  "a chosen size": { card: many.card, detail: many.detail, size: many.detail.sizes.at(-1)! },
  "shoes": { card: shoe.card, detail: shoe.detail, size: null },
  "measures from the photo": { card: one.card, detail: { ...one.detail, size_from: "photo", care: null }, size: null },
});
