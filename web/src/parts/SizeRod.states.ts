import { store } from "../shop/catalogue";
import { states } from "../workbench/states";
import SizeRod from "./SizeRod.vue";

export default states(SizeRod, "The size of a product: colour and length for the class, text for the measure.",
  Object.fromEntries(store.sizeClasses.map((c) => [`class ${c.id}`, { rod: c.id, mm: c.mm ?? 2400, $width: 200 }])));
