import { departments } from "../shop/catalogue";
import { longName } from "../workbench/samples";
import { states } from "../workbench/states";
import Crumbs from "./Crumbs.vue";

const d = departments[0]!;
const trail = [{ name: d.name, to: `/d/${d.id}` }];

export default states(Crumbs, "Where a page is in the store.", {
  "home only": { trail: [], here: d.name },
  "one level": { trail, here: d.categories[0]!.name },
  "two levels, long name": { trail: [...trail, { name: d.categories[0]!.name, to: `/d/${d.id}/${d.categories[0]!.id}` }], here: longName.name },
});
