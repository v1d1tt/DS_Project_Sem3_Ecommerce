import { expect, it } from "vitest";
import type { Card } from "../engine/types";
import { mixed } from "./deals";

const card = (item: number, size_class: number, h: number) => ({ item, size_class, size: { w: 10, d: 10, h, g: null } }) as Card;

it("takes the first product of each size class and starts with the largest", () => {
  expect(mixed([card(1, 5, 360), card(2, 10, 2029), card(3, 5, 420), card(4, 7, 914)]).map((c) => c.item)).toEqual([2, 4, 1]);
});
it("leaves the smallest out when there are more than six", () => {
  expect(mixed([1, 2, 3, 4, 5, 6, 7].map((n) => card(n, n, n * 100))).map((c) => c.item)).toEqual([7, 6, 5, 4, 3, 2]);
});
