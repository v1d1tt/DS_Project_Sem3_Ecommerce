import { longName, plain } from "../workbench/samples";
import { states } from "../workbench/states";
import SaveButton from "./SaveButton.vue";

export default states(SaveButton, "Keeps a product for later. A click turns it on and off.", {
  "icon only": { item: plain.item, name: plain.name, $width: 160 },
  "with text": { item: longName.item, name: longName.name, text: true, $width: 260 },
});
