import { pick, product } from "../workbench/samples";
import { states } from "../workbench/states";
import ModelView from "./ModelView.vue";
import Rod from "./Rod.vue";

// In development the library of the 3D view writes these two notices, on the product page too. Not here.
((globalThis as { litIssuedWarnings?: Set<string> }).litIssuedWarnings ??= new Set()).add("dev-mode").add("change-in-update");

const { card, detail } = await product(pick((c) => c.has_3d));
const colour = detail.colours.find((c) => c.model)!;
const photo = colour.photos.find((p) => p.kind === "main")!;
const state = { src: colour.model!, name: card.name, size: detail.size, photo, rod: Rod, $height: 480 };

export default states(ModelView, "The product in 3D at its true size.", {
  "a product in 3D": state,
  "the file does not load": { ...state, src: "/models/none.glb", $closed: true },
});
