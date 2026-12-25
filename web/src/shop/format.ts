// Turns numbers into text: money, measures, dates.
import type { Size } from "../engine/types";
import { store } from "./catalogue";
import { units, type Units } from "./prefs";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (cents: number) => usd.format(cents / 100);

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

function inches(mm: number): string {
  const n = mm / 25.4;
  if (n < 12) return trim(n, 1);
  const halves = Math.round(n * 2);
  return `${Math.floor(halves / 2)}${halves % 2 ? "½" : ""}`;
}
const plain = (mm: number, u: Units) => (u === "cm" ? trim(mm / 10, 1) : inches(mm));

/** 820 becomes 82 cm or 32½ in. */
export const length = (mm: number, u: Units = units.value) => `${plain(mm, u)} ${u}`;

/** Limits of a size class: 20 to 30 cm. The classes are round in cm; in inches the limits are rounded. */
export function classText(id: number, u: Units = units.value): string {
  const limit = (n: number) => { const mm = store.sizeClasses[n - 1]?.mm; return mm ? (u === "cm" ? mm / 10 : Math.round(mm / 25.4)) : null; };
  const from = limit(id - 1);
  const to = limit(id);
  return from === null ? `Up to ${to} ${u}` : to === null ? `Over ${from} ${u}` : `${from} to ${to} ${u}`;
}

/** W 82 × D 76 × H 71 cm */
export const sizeText = (s: Size, u: Units = units.value) => `W ${plain(s.w, u)} × D ${plain(s.d, u)} × H ${plain(s.h, u)} ${u}`;

export const weight = (g: number, u: Units = units.value) => {
  if (u === "cm") return g < 1000 ? `${Math.round(g)} g` : `${trim(g / 1000, 1)} kg`;
  const lb = g / 453.592;
  return lb < 1 ? `${trim(g / 28.3495, 1)} oz` : `${trim(lb, 1)} lb`;
};
export const volume = (litres: number, u: Units = units.value) => (u === "cm" ? (litres < 1 ? `${Math.round(litres * 1000)} ml` : `${trim(litres, 2)} L`) : litres < 1 ? `${trim(litres * 33.814, 1)} fl oz` : `${trim(litres * 1.0567, 1)} qt`);

/** Texts in the catalogue hold measures as {28cm}, {2.5kg}, {0.4L}, so that they follow the units switch. */
export const rich = (text: string, u: Units = units.value) =>
  text.replace(/\{(\d+(?:\.\d+)?)(cm|kg|L)\}/g, (_, n: string, unit: string) => (unit === "cm" ? length(Number(n) * 10, u) : unit === "kg" ? weight(Number(n) * 1000, u) : volume(Number(n), u)));

export const longest = (s: Size) => Math.max(s.w, s.d, s.h);

/** 102073 becomes 102-073, easier to read out on the phone. */
export const itemNumber = (item: number) => `${String(item).slice(0, 3)}-${String(item).slice(3)}`;

const day = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const date = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });
const stamp = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** For example 'Wed, Dec 30'. Its spaces do not break. */
export const dayText = (ms: number) => day.format(ms).replaceAll(" ", "\u00a0");
export const dateText = (ms: number) => date.format(ms);
export const timeText = (ms: number) => stamp.format(ms);

const DAY = 86_400_000;
/** Monday to Friday, without six days of the year, UTC. The engine counts the same way. */
function isWorkday(t: number): boolean {
  const day = new Date(t);
  const [weekday, month, date] = [day.getUTCDay(), day.getUTCMonth() + 1, day.getUTCDate()];
  if (weekday === 0 || weekday === 6 || ["1/1", "7/4", "12/25"].includes(`${month}/${date}`)) return false;
  // Memorial Day, Labor Day and Thanksgiving.
  return !(weekday === 1 && ((month === 5 && date > 24) || (month === 9 && date < 8))) && !(weekday === 4 && month === 11 && date > 21 && date < 29);
}
/** The day `n` working days after `from`. */
export function workingDay(from: number, n: number): number {
  let t = from;
  for (let left = n; left > 0;) {
    t += DAY;
    if (isWorkday(t)) left--;
  }
  return t;
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
