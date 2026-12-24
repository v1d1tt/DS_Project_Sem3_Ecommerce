import { departments } from "../shop/catalogue";
import { floor, placed } from "../shop/shelf";
import { large, small, tall } from "../workbench/samples";
import { states } from "../workbench/states";
import Standing from "./Standing.vue";

export default states(Standing, "Products next to each other on one floor at one scale.", {
  "a department": { row: departments[0]!.row, $height: 200, $ground: "bench-fill" },
  "at the left": { row: departments[1]!.row, place: "xMinYMax", $height: 200, $ground: "bench-fill" },
  "small, tall and large": { row: floor([small, tall, large].map(placed), 3, 3), place: "xMidYMax", $height: 200, $ground: "bench-fill" },
  "one product": { row: floor([placed(tall)], 1, 1.7), $height: 200, $width: 260, $ground: "bench-fill" },
  "none": { row: floor([], 1, 1.7), $height: 80, $width: 260, $ground: "bench-fill" },
});
