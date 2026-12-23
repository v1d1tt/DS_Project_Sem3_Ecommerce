// Sums for the sales page.
import type { Desk } from "../engine/types";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
/** Whole dollars: 1234567 cents become $12,346. */
export const dollars = (cents: number) => usd.format(cents / 100);

/** What the last `n` days sold, next to the `n` days before them. */
export function lastDays(days: Desk["days"], n: number) {
  const sum = (from: number, to: number) => days.filter((d) => d.ago >= from && d.ago < to).reduce((all, d) => all + d.revenue, 0);
  const now = sum(0, n);
  const before = sum(n, 2 * n);
  return { now, before, percent: before ? Math.round((now / before - 1) * 100) : null };
}
export function compared(percent: number | null): string {
  if (percent === null) return "";
  return percent === 0 ? "As much as in the 7 days before." : `${Math.abs(percent)}% ${percent > 0 ? "more" : "less"} than in the 7 days before.`;
}
