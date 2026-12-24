import { cart, longName } from "../workbench/samples";
import { states } from "../workbench/states";
import CartLine from "./CartLine.vue";

const one = cart.lines.find((l) => !l.was && l.qty === 1 && !l.size_name)!;
const two = cart.lines.find((l) => l.qty === 2)!;
const sized = cart.lines.find((l) => l.size_name)!;

export default states(CartLine, "One thing in the cart or in the list for later.", {
  "one": { line: one },
  "two, lower price": { line: two },
  "with a size": { line: sized },
  "only three left": { line: { ...one, stock: 3, max: 3 } },
  "at the limit": { line: { ...two, qty: two.max, total: two.price * two.max } },
  "sold out": { line: { ...one, qty: 0, total: 0, stock: 0 } },
  "long name": { line: { ...two, name: longName.name, maker: longName.maker } },
  "for later": { line: one, later: true },
  "for later, sold out": { line: { ...one, stock: 0 }, later: true },
});
