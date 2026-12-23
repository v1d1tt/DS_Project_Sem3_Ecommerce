// Things that everybody knows, to stand next to a product. Sizes in mm, drawn from the floor (y = 0) up.
export interface Thing { id: string; name: string; w: number; h: number; /** Filled shape. */ body: string; /** Lines on it. */ lines: string; /** Used first for products up to this size. */ upTo: number }

const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${-y - h}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const circle = (x: number, y: number, r: number) => `M${x - r} ${-y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

export const THINGS: Thing[] = [
  { id: "coin", name: "Quarter coin", w: 24.3, h: 24.3, body: circle(12.15, 12.15, 12.15), lines: circle(12.15, 12.15, 10.4), upTo: 40 },
  { id: "card", name: "Bank card", w: 85.6, h: 54, body: box(0, 0, 85.6, 54, 3.2), lines: `${box(9, 25, 12, 9.5, 1.5)}M9 -14h42M9 -8h24`, upTo: 130 },
  { id: "phone", name: "Phone", w: 71.5, h: 147, body: box(0, 0, 71.5, 147, 10), lines: `${box(4, 4, 63.5, 139, 7)}M28 -138h15`, upTo: 210 },
  { id: "bottle", name: "Wine bottle", w: 76, h: 300, body: "M4 0q-4 0 -4 -6v-176q0 -22 16 -36q9 -8 9 -22v-54q0 -6 4 -6h18q4 0 4 6v54q0 14 9 22q16 14 16 36v176q0 6 -4 6z", lines: "M1 -58h74M1 -140h74M25 -268h26", upTo: 420 },
  { id: "sheet", name: "A4 sheet", w: 210, h: 297, body: box(0, 0, 210, 297, 2), lines: "M28 -252h100M28 -222h154M28 -200h154M28 -178h154M28 -156h154M28 -134h110", upTo: 620 },
  { id: "person", name: "You", w: 490, h: 1700, body: `${circle(245, 1585, 115)}M95 -1440h300a95 95 0 0 1 95 95v520a42 42 0 0 1 -84 0v-470h-22v1233a62 62 0 0 1 -124 0v-720h-30v720a62 62 0 0 1 -124 0v-1233h-22v470a42 42 0 0 1 -84 0v-520a95 95 0 0 1 95 -95z`, lines: "", upTo: 2600 },
  { id: "door", name: "Door", w: 820, h: 2030, body: box(0, 0, 820, 2030, 6), lines: `${box(110, 1080, 600, 800, 4)}${box(110, 150, 600, 760, 4)}${circle(740, 1000, 26)}`, upTo: Infinity },
];
