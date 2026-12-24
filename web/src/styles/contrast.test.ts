// @vitest-environment node
// Contrast of the colour pairs that the store uses (WCAG 2): 4.5 to 1 for text, 3 to 1 for the focus frame.
// @ts-expect-error The web project has no Node types. This file runs in Node only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Read from disk: the test run gives an empty text for a style sheet that is imported.
const source = (path: string): string => readFileSync(`web/src/${path}`, "utf8");
const tokens = Object.fromEntries([...source("styles/tokens.css").matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1]!, m[2]!]));
const colour = (name: string) => (name.startsWith("#") ? name : tokens[name]!);

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function ratio(a: string, b: string) {
  const [light, dark] = [luminance(colour(a)), luminance(colour(b))].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}
const rods = Array.from({ length: 10 }, (_, i) => i + 1);
/** Rods on which the home page writes in ink when the pointer is on them; on the others it keeps --on-n. */
const INK_ON_DEEP = [...source("home/LineUp.vue").matchAll(/\.rods \.rod-(\d+):hover/g)].map((m) => Number(m[1]));
/** A colour that a part writes itself, not as a token. */
const inPart = (source: string, selector: RegExp) => new RegExp(`${selector.source}[^}]*?[\\s{;]color: (#[0-9a-f]{6})`).exec(source)![1]!;

const text: [string, string, string][] = [
  ...rods.flatMap((n): [string, string, string][] => [
    [`text on rod ${n}`, `on-${n}`, `rod-${n}`],
    [`ink on wash ${n}`, "ink", `wash-${n}`],
    [`grey text on wash ${n}`, "soft", `wash-${n}`],
    [`the size button ${n} under the pointer`, INK_ON_DEEP.includes(n) ? "ink" : `on-${n}`, `deep-${n}`],
  ]),
  ["ink on white", "ink", "ground"], ["ink on a grey ground", "ink", "ground-2"], ["grey text on white", "soft", "ground"], ["grey text on a grey ground", "soft", "ground-2"],
  ["a button under the pointer", "#ffffff", "ink-2"], ["an error on white", "bad", "ground"], ["an error and low stock on a grey ground", "bad", "ground-2"], ["a message about an error", "#ffffff", "bad"],
  ["success and stock on white", "good", "ground"], ["success on a grey ground", "good", "ground-2"], ["a used code", "good", "wash-3"],
  ["the sale price and the cart badge", "#ffffff", "rod-2"], ["the undo button and the skip link", "ink", "rod-5"],
  ["the demo line in the header", inPart(source("parts/SiteHeader.vue"), /\.demo \{/), "ink"], ["the units switch", inPart(source("parts/SiteHeader.vue"), /\.units span/), "ink"],
  ["the note in the footer", inPart(source("parts/SiteFooter.vue"), /\.note \{/), "ink"], ["a link in the footer", inPart(source("parts/SiteFooter.vue"), /nav li a, \.last a/), "ink"], ["the last line of the footer", inPart(source("parts/SiteFooter.vue"), /\.last \{/), "ink"],
];

describe("text", () => {
  it.each(text)("%s has 4.5 to 1 or more", (_, fore, ground) => expect(ratio(fore, ground)).toBeGreaterThanOrEqual(4.5));
});

describe("the focus frame", () => {
  it("is an ink ring next to a white ring, 3 to 1 or more apart", () => {
    expect(source("styles/base.css")).toMatch(/:focus-visible \{ outline: 3px solid var\(--ink\);[^}]*box-shadow:[^;}]*#fff/);
    expect(ratio("ink", "#ffffff")).toBeGreaterThanOrEqual(3);
  });
  it.each(rods)("on the size button %i has 3 to 1 or more", (n) => expect(ratio(`on-${n}`, `rod-${n}`)).toBeGreaterThanOrEqual(3));
});
