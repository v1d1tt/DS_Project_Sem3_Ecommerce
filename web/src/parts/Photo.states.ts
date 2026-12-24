import { pick, plain, product, tall, wide } from "../workbench/samples";
import { states } from "../workbench/states";
import Photo from "./Photo.vue";

const main = plain.colours[plain.colour]!.photo;
const scene = pick((c) => c.colours[c.colour]!.scene !== null);
const { detail } = await product(plain);
const other = detail.colours[0]!.photos.find((p) => p.kind === "angle" || p.kind === "detail") ?? main;

export default states(Photo, "One photo, with the file size that fits its place.", {
  "main": { photo: main, alt: plain.name, sizes: "240px", $width: 260 },
  "second view": { photo: other, alt: plain.name, sizes: "240px", $width: 260 },
  "in a room": { photo: scene.colours[scene.colour]!.scene!, alt: scene.name, sizes: "240px", $width: 260 },
  "tall": { photo: tall.colours[tall.colour]!.photo, alt: tall.name, sizes: "240px", room: 0.82, eager: true, $width: 260 },
  "wide": { photo: wide.colours[wide.colour]!.photo, alt: wide.name, sizes: "240px", room: 0.82, $width: 260 },
});
