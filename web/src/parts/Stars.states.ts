import { states } from "../workbench/states";
import Stars from "./Stars.vue";

export default states(Stars, "A rating, rounded to half a star.", {
  "none": { rating: 0, count: 0, $width: 200 },
  "one": { rating: 1, count: 1, $width: 200 },
  "half": { rating: 3.3, count: 27, $width: 200 },
  "full": { rating: 5, count: 1284, $width: 200 },
  "no count": { rating: 4.5, $width: 200 },
  "large": { rating: 4.2, size: 22, $width: 200 },
});
