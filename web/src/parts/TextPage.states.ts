import { h } from "vue";
import { departments } from "../shop/catalogue";
import { states } from "../workbench/states";
import TextPage from "./TextPage.vue";

const d = departments[0]!;
const text = () => ["Delivery", "Returns"].map((name) => h("section", { class: "prose", id: name.toLowerCase() }, [h("h2", name), h("p", "Standard delivery takes 3 to 5 working days. You can send a thing back within 60 days.")]));

export default states(TextPage, "A page to read: a head, a list of its parts and the text.", {
  "with a list of parts": { rod: d.rod, title: "Help", line: "Delivery, returns and answers.", parts: [{ id: "delivery", name: "Delivery" }, { id: "returns", name: "Returns" }], row: d.row, $slot: text, $ground: "bench-bleed" },
  "text only": { rod: 7, title: "Terms", $slot: text, $ground: "bench-bleed" },
});
