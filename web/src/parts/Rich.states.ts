import { states } from "../workbench/states";
import Rich from "./Rich.vue";

export default states(Rich, "Text from the catalogue. Its measures follow the units switch.", {
  "with measures": { text: "A shade of {28cm}, a weight of {2.5kg} and room for {0.4L}." },
  "plain text": { text: "Nothing to change here." },
});
