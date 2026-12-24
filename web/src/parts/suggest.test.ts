import { describe, expect, it } from "vitest";
import type { Card } from "../engine/types";
import { optionsOf, thatFit } from "./suggest";

const card = (item: number) => ({ item, slug: `sofa-${item}`, name: `Sofa ${item}`, price: 64900, price_from: item === 2 }) as Card;
const options = optionsOf({
  total: 6,
  corrected: [],
  searches: ["sofa throw", "sofa lamp", "sofa table", "sofa pillow"],
  categories: [{ department: "furniture", category: "sofas", name: "Sofas", count: 6 }],
  cards: [1, 2, 3, 4, 5].map(card),
});

describe("the suggestions", () => {
  it("are kinds of products, then four products, then three searches", () =>
    expect(options.map((o) => o.kind)).toEqual(["category", ...Array<string>(4).fill("product"), ...Array<string>(3).fill("search")]));
  it("say when a price is the lowest of several", () => expect(options.slice(1, 3).map((o) => o.sub)).toEqual(["$649.00", "from $649.00"]));
  it("all show when there is room", () => expect(thatFit(options, 26)).toEqual(options));
  it("stop before the first line that would be cut", () => expect([25.9, 17.75, 17.7].map((room) => thatFit(options, room).length)).toEqual([7, 5, 4]));
  it("never disappear", () => expect(thatFit(options, 0)).toHaveLength(3));
});
