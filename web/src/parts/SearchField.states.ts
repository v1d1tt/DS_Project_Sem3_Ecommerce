import { states } from "../workbench/states";
import SearchField from "./SearchField.vue";

export default states(SearchField, "The search box. Type two letters to see suggestions.", {
  "empty": { $height: 96 },
  "with the text of the address": { $route: "/search?q=lamp+under+40+cm", $height: 96 },
  "narrow": { $width: 300, $height: 96 },
});
