import { longName, plain } from "../workbench/samples";
import { states } from "../workbench/states";
import CompareButton from "./CompareButton.vue";

export default states(CompareButton, "Adds a product to the comparison. A click turns it on and off.", {
  "icon only": { item: plain.item, name: plain.name, $width: 160 },
  "with text": { item: longName.item, name: longName.name, text: true, $width: 260 },
});
