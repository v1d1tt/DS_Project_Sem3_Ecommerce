import { say } from "../shop/say";
import { longName, plain } from "../workbench/samples";
import { states } from "../workbench/states";
import Messages from "./Messages.vue";

// The messages are the same for the whole page, so they also show in the place of the real ones.
export default states(Messages, "Short messages: under the cart while a wide window shows it, else at the lower edge. A message stays while the pointer is on it.", {
  "say one with a button": {
    $height: 200,
    $act: {
      "A message": () => say("Your details are saved."),
      "Something is in the cart": () => say(`${plain.name} is in your cart.`, { name: "Undo", run: () => {} }, "plain", true),
      "With Undo": () => say(`${plain.name} is removed.`, { name: "Undo", run: () => {} }),
      "A long one": () => say(`${longName.name} is saved for later. Only 2 are left, so your cart has 2 now.`, { name: "Undo", run: () => {} }),
      "A problem": () => say("This code needs a cart of $50.00 or more.", undefined, "bad"),
    },
  },
});
