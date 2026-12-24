// A made-up order history, the same on every build. Best sellers, 'often bought
// together' and the sales page read it. The site marks these numbers as sample data.
import type { PlacedProduct } from "./files.ts";

/** Small seeded generator (mulberry32), so a build never changes the numbers. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Which categories people buy together. */
const GOES_WITH: Record<string, string[]> = {
  sofas: ["cushions", "rugs", "coffee-side-tables", "floor-lamps", "pillows-throws"],
  armchairs: ["cushions", "floor-lamps", "coffee-side-tables", "stools-benches"],
  "dining-chairs": ["desks-dining-tables", "dinnerware", "ceiling-lights"],
  "stools-benches": ["armchairs", "rugs", "pillows-throws"],
  "coffee-side-tables": ["table-lamps", "vases-planters", "rugs"],
  "desks-dining-tables": ["table-lamps", "computer", "office", "dining-chairs"],
  "beds-headboards": ["bedding", "pillows-throws", "table-lamps", "coffee-side-tables"],
  "storage-shelving": ["vases-planters", "office", "clocks"],
  "table-lamps": ["coffee-side-tables", "desks-dining-tables", "table-lamps"],
  "floor-lamps": ["armchairs", "rugs", "vases-planters"],
  "ceiling-lights": ["wall-lights", "ladders-hardware", "hand-tools"],
  "wall-lights": ["mirrors", "hand-tools", "wall-art"],
  rugs: ["cushions", "coffee-side-tables", "floor-lamps"],
  mirrors: ["wall-lights", "bathroom", "hand-tools"],
  clocks: ["wall-art", "office"],
  "vases-planters": ["vases-planters", "coffee-side-tables", "cushions"],
  cushions: ["pillows-throws", "cushions", "rugs"],
  "wall-art": ["hand-tools", "clocks", "mirrors"],
  cookware: ["cutlery-utensils", "cookware", "dinnerware"],
  dinnerware: ["glasses-mugs", "cutlery-utensils", "dinnerware"],
  "glasses-mugs": ["dinnerware", "small-appliances", "glasses-mugs"],
  "cutlery-utensils": ["dinnerware", "cookware"],
  "small-appliances": ["glasses-mugs", "cookware"],
  bedding: ["pillows-throws", "bedding", "towels-mats"],
  "pillows-throws": ["bedding", "cushions"],
  "towels-mats": ["bathroom", "towels-mats", "bedding"],
  bathroom: ["towels-mats", "mirrors", "hand-tools"],
  audio: ["power-cables", "computer", "backpacks"],
  computer: ["power-cables", "computer", "office", "desks-dining-tables"],
  "power-cables": ["computer", "audio", "power-cables"],
  office: ["computer", "table-lamps", "office"],
  "fans-air": ["power-cables", "office"],
  trainers: ["yoga-stretching", "strength", "backpacks"],
  boots: ["backpacks", "handbags"],
  "smart-shoes": ["handbags", "wallets-small", "earrings"],
  sandals: ["handbags", "patio-camping", "garden-games"],
  backpacks: ["wallets-small", "trainers", "suitcases"],
  handbags: ["wallets-small", "smart-shoes", "necklaces-bracelets"],
  suitcases: ["wallets-small", "backpacks", "suitcases"],
  "wallets-small": ["handbags", "backpacks"],
  earrings: ["necklaces-bracelets", "rings", "earrings"],
  "necklaces-bracelets": ["earrings", "rings"],
  rings: ["earrings", "necklaces-bracelets"],
  "hand-tools": ["tool-sets", "hand-tools", "ladders-hardware"],
  "tool-sets": ["hand-tools", "ladders-hardware"],
  "handles-knobs": ["hand-tools", "handles-knobs"],
  "ladders-hardware": ["hand-tools", "tool-sets"],
  strength: ["yoga-stretching", "strength", "trainers"],
  "yoga-stretching": ["strength", "yoga-stretching"],
  "garden-games": ["patio-camping", "garden-games"],
  "patio-camping": ["garden-games", "vases-planters"],
  "pet-beds": ["bowls-walks", "crates-gates", "pet-beds"],
  "cat-trees": ["pet-beds", "bowls-walks"],
  "crates-gates": ["pet-beds", "bowls-walks"],
  "bowls-walks": ["pet-beds", "bowls-walks"],
};

export const ORDERS = 3200;
export const DAYS = 90;

/** Each order is [days ago, product index, product index, ...]. Products on the home page sell more. */
export function sampleOrders(products: PlacedProduct[], home: Set<number>): number[][] {
  if (!products.length) return [];
  const rnd = seeded(20261223);
  const byCategory = new Map<string, number[]>();
  products.forEach((p, i) => byCategory.set(p.category, [...(byCategory.get(p.category) ?? []), i]));
  // How well a product sells: things that are cheap, well rated or come in more colours sell more, a few sell very well.
  const weight = products.map((p) => {
    const stars = p.reviews.reduce((s, r) => s + r.stars, 0) / Math.max(1, p.reviews.length);
    return (0.15 + rnd() ** 3 * 4) * (stars / 4) ** 2 * (0.6 + 5 / Math.sqrt(p.price + 30)) * (0.7 + 0.3 * Math.min(4, p.colours.length)) * (p.was ? 1.35 : 1) * (home.has(p.item) ? 2.4 : 1);
  });
  const total = weight.reduce((a, b) => a + b, 0);
  const pick = () => {
    let x = rnd() * total;
    for (let i = 0; i < weight.length; i++) if ((x -= weight[i]!) <= 0) return i;
    return weight.length - 1;
  };
  // Two or three fixed companions for each product, so that pairs repeat as they do in a real shop.
  const friends = products.map((p) => {
    const out: number[] = [];
    for (const category of (GOES_WITH[p.category] ?? []).slice(0, 4)) {
      const list = byCategory.get(category) ?? [];
      if (list.length) out.push(list[Math.floor(rnd() * list.length)]!);
    }
    return out;
  });
  const orders: number[][] = [];
  for (let n = 0; n < ORDERS; n++) {
    // More orders on recent days and at weekends.
    const day = Math.floor((1 - Math.sqrt(1 - rnd() * 0.75)) * 2 * DAYS * 0.999);
    const basket = new Set([pick()]);
    const more = rnd() < 0.42 ? 0 : 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < more; k++) {
      const last = [...basket][Math.floor(rnd() * basket.size)]!;
      const near = friends[last]!;
      basket.add(near.length && rnd() < 0.72 ? near[Math.floor(rnd() ** 1.4 * near.length)]! : pick());
    }
    orders.push([Math.min(DAYS - 1, day), ...basket]);
  }
  return orders.sort((a, b) => b[0]! - a[0]!);
}

/**
 * How many people gave 1, 2, 3, 4 and 5 stars: the written reviews, and ratings without words in step with
 * the units sold. New products have few.
 */
export function sampleRatings(products: PlacedProduct[], orders: number[][], isNew: Set<number>): number[][] {
  const rnd = seeded(20261224);
  const sold = products.map(() => 0);
  for (const [, ...items] of orders) for (const i of items) sold[i]!++;
  return products.map((p, i) => {
    const counts = [0, 0, 0, 0, 0];
    for (const r of p.reviews) counts[r.stars - 1]!++;
    const written = p.reviews.reduce((s, r) => s + r.stars, 0) / Math.max(1, p.reviews.length);
    const goal = Math.min(4.8, Math.max(3.1, written + (rnd() - 0.4) * 0.8));
    const more = isNew.has(p.item) ? Math.floor(rnd() * 5) : Math.floor(sold[i]! * (0.7 + rnd() * 1.3));
    // Each star less is `r` times as likely. The right `r` gives the wanted average.
    let [low, high] = [0.02, 1];
    let share: number[] = [];
    for (let n = 0; n < 24; n++) {
      const r = (low + high) / 2;
      const raw = [4, 3, 2, 1, 0].map((k) => r ** k);
      const sum = raw.reduce((a, b) => a + b);
      share = raw.map((x) => x / sum);
      if (share.reduce((s, x, k) => s + x * (k + 1), 0) > goal) low = r; else high = r;
    }
    for (let n = 0; n < more; n++) {
      let x = rnd();
      const star = share.findIndex((s) => (x -= s) <= 0);
      counts[star < 0 ? 4 : star]!++;
    }
    return counts;
  });
}
