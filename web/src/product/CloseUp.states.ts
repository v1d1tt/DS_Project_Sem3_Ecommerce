import { large, product } from "../workbench/samples";
import { states } from "../workbench/states";
import CloseUp from "./CloseUp.vue";

const photos = (await product(large)).detail.colours[0]!.photos;
const alts = photos.map((_, i) => `${large.name}, photo ${i + 1}`);
const open = (closeUp: InstanceType<typeof CloseUp>) => closeUp.open();
const $act = { "Open the close-up": open };

export default states(CloseUp, "One photo of the product page, as large as the window.", {
  "all photos": { photos, alts, at: 0, $act, $width: 360 },
  "one photo": { photos: photos.slice(0, 1), alts: alts.slice(0, 1), at: 0, $act, $width: 360 },
});
