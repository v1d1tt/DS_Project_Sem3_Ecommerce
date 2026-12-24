import { states } from "../workbench/states";
import Ask from "./Ask.vue";

const open = (ask: InstanceType<typeof Ask>) => ask.open();

export default states(Ask, "A question before a step that cannot be taken back.", {
  "with its own words for no": { title: "Cancel YS-1042?", text: "The things go back to the shelf. This cannot be undone.", yes: "Cancel the order", no: "Keep it", $act: { "Open the question": open }, $width: 360 },
  "with the usual no": { title: "Forget everything?", text: "Your cart, saved items and orders are removed from this browser.", yes: "Forget it all", $act: { "Open the question": open }, $width: 360 },
  "long text": { title: "Send back all the things of this order to the store?", text: "Every product in the order goes back, also the ones that you like. The money returns to you when the store has all of them, which can take some days.", yes: "Start the return of everything", $act: { "Open the question": open }, $width: 360 },
});
