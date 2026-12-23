import { describe, expect, it } from "vitest";
import { compared, dollars, lastDays } from "./sums";

const days = Array.from({ length: 30 }, (_, ago) => ({ ago, orders: 1, units: 1, revenue: ago < 7 ? 13_000 : 10_000 }));

describe("sales sums", () => {
  it("compares a week with the week before", () => expect(lastDays(days, 7)).toEqual({ now: 91_000, before: 70_000, percent: 30 }));
  it("gives no percent when the week before sold nothing", () => expect(lastDays(days.map((d) => ({ ...d, revenue: d.ago < 7 ? 1 : 0 })), 7).percent).toBeNull());
  it("says it in words", () => {
    expect(compared(30)).toBe("30% more than in the 7 days before.");
    expect(compared(-4)).toBe("4% less than in the 7 days before.");
    expect(compared(0)).toBe("As much as in the 7 days before.");
    expect(compared(null)).toBe("");
  });
  it("writes whole dollars", () => expect(dollars(1_234_567)).toBe("$12,346"));
});
