import { desk } from "../workbench/samples";
import { states } from "../workbench/states";
import DayChart from "./DayChart.vue";

export default states(DayChart, "Money of each day as columns.", {
  "thirty days": { days: desk.days, last: 7 },
  "one day far above the others": { days: desk.days.map((d) => (d.ago === 3 ? { ...d, revenue: d.revenue * 20 } : d)), last: 1 },
  "nothing sold": { days: desk.days.map((d) => ({ ...d, orders: 0, units: 0, revenue: 0 })), last: 7 },
});
