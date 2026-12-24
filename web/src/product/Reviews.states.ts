import { plain, product } from "../workbench/samples";
import { states } from "../workbench/states";
import Reviews from "./Reviews.vue";

const { card, detail } = await product(plain);

export default states(Reviews, "Ratings and reviews. A review that you write stays in your own shop.", {
  "with reviews": { card, detail },
  "none yet": { card: { ...card, item: 1, rating: 0, reviews: 0 }, detail: { ...detail, ratings: [0, 0, 0, 0, 0], reviews: [] } },
  "long text": { card: { ...card, item: 2 }, detail: { ...detail, ratings: [1, 0, 2, 40, 1200], reviews: detail.reviews.slice(0, 1).map((r) => ({ ...r, title: "A very long title that says all of it in one line and then some more", text: Array(8).fill(r.text).join(" "), name: "Alexandria Montgomery-Fitzgerald" })) } },
});
