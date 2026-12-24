import { states } from "../workbench/states";
import Icon from "./Icon.vue";
import { ICONS, type IconName } from "./icons";

const all = Object.fromEntries((Object.keys(ICONS) as IconName[]).map((name) => [name, { name, $width: 72 }]));

export default states(Icon, "One drawn set of icons.", {
  ...all,
  "size 14": { name: "close", size: 14, $width: 72 },
  "size 40": { name: "ruler", size: 40, $width: 72 },
});
