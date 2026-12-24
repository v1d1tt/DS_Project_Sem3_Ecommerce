import { cards } from "../workbench/samples";
import { states } from "../workbench/states";
import CardRow from "./CardRow.vue";

export default states(CardRow, "A row of products that scrolls sideways.", {
  "many, with a link": { title: "Most popular", cards: cards.slice(0, 12), to: "/search", $ground: "bench-side" },
  "a link with its own words": { title: "Lower prices", cards: cards.filter((c) => c.was).slice(0, 12), to: "/deals", more: "All deals", $ground: "bench-side" },
  "two, so no buttons": { title: "Seen before", cards: cards.slice(0, 2), $ground: "bench-side" },
});
