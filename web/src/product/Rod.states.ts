import { states } from "../workbench/states";
import Rod from "./Rod.vue";

export default states(Rod, "A measuring rod in a drawing. Its colour is the size class of its length.", {
  "flat": { x: 20, y: 12, mm: 420, px: 0.7, label: "W 42 cm", $svg: [340, 60], $width: 360 },
  "upright": { x: 60, y: 230, mm: 420, px: 0.5, up: true, label: "H 42 cm", $svg: [120, 240], $width: 160 },
  "very short": { x: 60, y: 12, mm: 20, px: 1, label: "2 cm", $svg: [160, 60], $width: 190 },
  "lightest colour": { x: 20, y: 12, mm: 45, px: 5, label: "4.5 cm", $svg: [280, 60], $width: 300 },
  "long, a mark each 10 cm": { x: 20, y: 12, mm: 2400, px: 0.1, label: "W 240 cm", $svg: [300, 60], $width: 320 },
});
