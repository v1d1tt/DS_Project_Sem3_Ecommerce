import { departments } from "../shop/catalogue";
import { cards } from "../workbench/samples";
import { states } from "../workbench/states";
import { floor, placed } from "../shop/shelf";
import PageHead from "./PageHead.vue";

const [d, e] = departments as [(typeof departments)[number], (typeof departments)[number]];
const things = cards.slice(0, 16).map(placed);

export default states(PageHead, "The head of a page. The colour is the size class of the largest thing in it, and white without things.", {
  "with products": { rod: d.rod, title: d.name, line: d.line, row: d.row, pair: floor(things, 2, 1.7), $ground: "bench-bleed" },
  "low, without a line": { rod: e.rod, title: e.name, low: true, row: e.row, $ground: "bench-bleed" },
  "white, with the ten rods": { title: "Help", line: "Delivery, returns, shoe sizes and answers.", low: true, stairs: true, $ground: "bench-bleed" },
  "long title": { rod: 2, title: "Extraordinarily comfortable reading chairs and footstools", low: true, line: "A long search text stands as the title.", row: floor(things, 5, 4.4), pair: floor(things, 2, 1.7), $ground: "bench-bleed" },
  "text in the slot": { title: "Your orders", low: true, $slot: "Track, cancel, return or repeat an order.", $ground: "bench-bleed" },
});
