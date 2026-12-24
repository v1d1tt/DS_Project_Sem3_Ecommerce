import { afterEach, describe, expect, it } from "vitest";
import { classText, dateText, dayText, itemNumber, length, longest, money, plural, rich, sizeText, timeText, volume, weight, workingDay } from "./format";
import { units } from "./prefs";

const size = { w: 820, d: 760, h: 710, g: null };
afterEach(() => { units.value = "cm"; });

describe("money", () => {
  it("shows whole cents as dollars", () => expect([0, 1, 650, 123_456].map(money)).toEqual(["$0.00", "$0.01", "$6.50", "$1,234.56"]));
});

describe("lengths", () => {
  it("shows cm with at most one decimal", () => expect([1, 50, 815, 820].map((mm) => length(mm, "cm"))).toEqual(["0.1 cm", "5 cm", "81.5 cm", "82 cm"]));
  it("shows inches with one decimal below a foot", () => expect([25.4, 100, 300].map((mm) => length(mm, "in"))).toEqual(["1 in", "3.9 in", "11.8 in"]));
  it("shows halves of an inch from 12 in", () => expect([304.8, 311, 312, 820].map((mm) => length(mm, "in"))).toEqual(["12 in", "12 in", "12½ in", "32½ in"]));
  it("follows the units that the visitor picked", () => {
    units.value = "in";
    expect(length(820)).toBe("32½ in");
    expect(sizeText(size)).toBe("W 32½ × D 30 × H 28 in");
  });
  it("writes the three sides with one unit", () => expect(sizeText(size, "cm")).toBe("W 82 × D 76 × H 71 cm"));
  it("takes the longest of the three sides", () => expect([longest(size), longest({ ...size, d: 900 }), longest({ ...size, h: 1000 })]).toEqual([820, 900, 1000]));
});

describe("size classes", () => {
  it("names each class by its limits in cm", () =>
    expect([1, 2, 7, 9, 10].map((id) => classText(id, "cm"))).toEqual(["Up to 5 cm", "5 to 10 cm", "75 to 100 cm", "150 to 200 cm", "Over 200 cm"]));
  it("rounds the limits in inches", () => expect([1, 2, 10].map((id) => classText(id, "in"))).toEqual(["Up to 2 in", "2 to 4 in", "Over 79 in"]));
});

describe("weight and volume", () => {
  it("changes from g to kg at 1000 g", () => expect([999, 1000, 2540].map((g) => weight(g, "cm"))).toEqual(["999 g", "1 kg", "2.5 kg"]));
  it("changes from oz to lb at one pound", () => expect([28.3495, 448, 453.592, 2000].map((g) => weight(g, "in"))).toEqual(["1 oz", "15.8 oz", "1 lb", "4.4 lb"]));
  it("changes from ml to L at one litre", () => expect([0.35, 0.999, 1, 1.75].map((l) => volume(l, "cm"))).toEqual(["350 ml", "999 ml", "1 L", "1.75 L"]));
  it("changes from fl oz to qt at one litre", () => expect([0.5, 1].map((l) => volume(l, "in"))).toEqual(["16.9 fl oz", "1.1 qt"]));
});

describe("rich text", () => {
  const text = "Seat {45cm} high, {2.5kg}, holds {0.4L}.";
  it("writes each measure in the picked units", () => {
    expect(rich(text, "cm")).toBe("Seat 45 cm high, 2.5 kg, holds 400 ml.");
    expect(rich(text, "in")).toBe("Seat 17½ in high, 5.5 lb, holds 13.5 fl oz.");
  });
  it("leaves text that is not a measure as it is", () => {
    const odd = "{} {cm} {-5cm} {5 cm} {1,5kg} {5mm} {5CM} {.5L} {5cm {kg}} $1 {{";
    expect(rich(odd, "in")).toBe(odd);
  });
  it("keeps the outer braces of a doubled measure and does not take HTML as anything special", () => expect(rich("<b>{{10cm}}</b>", "cm")).toBe("<b>{10 cm}</b>"));
});

describe("numbers and dates", () => {
  it("puts a dash in the item number", () => expect(itemNumber(102073)).toBe("102-073"));
  it("counts in words", () => expect([plural(0, "review"), plural(1, "review"), plural(2, "review"), plural(1234, "match", "matches")]).toEqual(["0 reviews", "1 review", "2 reviews", "1,234 matches"]));
  it("writes a delivery day with spaces that do not break", () => expect(dayText(Date.UTC(2026, 11, 30))).toBe("Wed,\u00a0Dec\u00a030"));
  it("writes a date and a time", () => {
    const noon = new Date(2026, 11, 30, 12, 5).getTime();
    expect(dateText(noon)).toBe("December 30, 2026");
    expect(timeText(noon)).toMatch(/^Dec 30,? (at )?12:05\sPM$/);
  });
  it("counts only Monday to Friday as working days", () => {
    const thursday = Date.UTC(2026, 11, 24, 23, 30);
    const day = (from: number, n: number) => new Date(workingDay(from, n)).getUTCDate();
    expect([0, 1, 2, 3].map((n) => day(thursday, n))).toEqual([24, 25, 28, 29]);
    expect(day(Date.UTC(2026, 11, 26), 1)).toBe(28);
    expect(day(Date.UTC(2026, 11, 27), 1)).toBe(28);
  });
});
