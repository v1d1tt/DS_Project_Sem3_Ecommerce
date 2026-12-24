// npm run catalog: checks catalog/ and writes what the shop reads.
//   web/src/generated/catalog.json   the index for the engine: search, filters, cart
//   web/src/generated/shop.json      store settings and departments for the pages
//   web/public/data/p/<slug>.json    one file per product for its page
import { mkdirSync, readdirSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { readCatalog, type Catalog } from "./read.ts";
import { sampleOrders, sampleRatings } from "./history.ts";
import { pictureWidth, shownSides } from "./scale.ts";
import { SHOE_SIZES, modelKey, slugify, type PlacedProduct, type ProductPhoto, type StandingEntry } from "./files.ts";

const cents = (dollars: number) => Math.round(dollars * 100);
const mm = (cm: number) => Math.round(cm * 10);
const grams = (kg: number | undefined) => (kg === undefined ? null : Math.round(kg * 1000));
const size = (s: { w: number; d: number; h: number; kg?: number }) => ({ w: mm(s.w), d: mm(s.d), h: mm(s.h), g: grams(s.kg) });

/** The newest products are marked as new. Relative, so the mark never runs out. */
const NEW_COUNT = 24;

export function photo(catalog: Catalog, product: PlacedProduct, p: ProductPhoto) {
  const facts = catalog.photos[`${product.item}/${p.file}`];
  const wide = p.kind === "main" && facts ? pictureWidth(product, facts) : null;
  return { src: `/photos/${product.item}/${p.file}`, w: facts?.w ?? 960, h: facts?.h ?? 960, box: facts?.box ?? null, mm: wide === null ? null : mm(wide), tone: facts?.tone ?? null, kind: p.kind, note: p.note ?? "" };
}

export function sizesOf(p: PlacedProduct) {
  if (p.scale) return SHOE_SIZES[p.scale].map((name) => ({ id: name, name, ...size(p.size), price: cents(p.price) }));
  return (p.sizes ?? []).map((s) => ({ id: slugify(s.name), name: s.name, ...size({ ...p.size, ...s }), price: cents(s.price) }));
}

const turns = (catalog: Catalog, p: PlacedProduct) => !catalog.departments.departments.some((d) => d.categories.some((c) => c.id === p.category && c.hangs));

export function engineCatalog(catalog: Catalog) {
  const { store, departments, synonyms, products } = catalog;
  const newest = new Set([...products].sort((a, b) => (a.added < b.added ? 1 : -1)).slice(0, NEW_COUNT).map((p) => p.item));
  const home = new Set([...catalog.lineup, ...catalog.rooms, ...departments.departments.flatMap((d) => [d.sign, ...d.row])].map((s) => s.item));
  const orders = sampleOrders(products, home);
  const ratings = sampleRatings(products, orders, newest);
  return {
    store: {
      own_label: store.ownLabel,
      low_stock: store.lowStock,
      max_per_line: store.maxPerLine,
      returns_days: store.returns.days,
      large: { side: mm(store.delivery.large.side), g: store.delivery.large.kg * 1000 },
      size_classes: store.sizeClasses.map((c) => (c.upTo === null ? null : mm(c.upTo))),
      delivery: store.delivery.options.map((o) => ({ id: o.id, name: o.name, days: o.days, price: cents(o.price), free_from: o.freeFrom === null ? null : cents(o.freeFrom), large: o.for === "large" })),
      promos: store.promos.map((p) => ({ code: p.code, text: p.text, kind: p.kind, value: p.kind === "amount" ? cents(p.value) : p.value, from: cents(p.from), first_order: p.firstOrder ?? false })),
    },
    attributes: Object.entries(departments.attributes).map(([id, a]) => ({ id, name: a.name, kind: a.kind })),
    departments: departments.departments.map((d) => ({ id: d.id, name: d.name, categories: d.categories.map((c) => ({ id: c.id, name: c.name, attributes: Object.keys(c.attributes) })) })),
    synonyms,
    products: products.map((p, i) => ({
      item: p.item,
      slug: p.slug,
      name: p.name,
      maker: p.maker === "store" ? store.ownLabel : p.maker,
      department: p.department,
      category: p.category,
      price: cents(p.price),
      was: p.was === undefined ? null : cents(p.was),
      added: p.added,
      is_new: newest.has(p.item),
      summary: p.summary,
      size: size(p.size),
      turns: turns(catalog, p),
      materials: p.materials,
      attributes: p.attributes ?? {},
      keywords: p.keywords,
      ratings: ratings[i]!,
      sizes: sizesOf(p),
      colours: p.colours.map((c) => {
        const scene = c.photos.find((x) => x.kind === "scene");
        return { id: slugify(c.name), name: c.name, family: c.family, swatch: c.swatch, stock: [c.stock].flat(), photo: photo(catalog, p, c.photos[0]!), scene: scene ? photo(catalog, p, scene) : null, model: Boolean(catalog.models[modelKey(p.item, c.name)]?.bytes) };
      }),
    })),
    orders,
  };
}

/** `ratings`: how many people gave 1 to 5 stars. */
export function productDetail(catalog: Catalog, p: PlacedProduct, ratings: number[]) {
  return {
    item: p.item,
    slug: p.slug,
    summary: p.summary,
    description: p.description,
    highlights: p.highlights,
    size: size(p.size),
    turns: turns(catalog, p),
    size_from: p.sizeFrom ?? null,
    measures: Object.entries(p.measures ?? {}).map(([name, cm]) => ({ name, mm: mm(cm) })),
    materials: p.materials,
    specs: Object.entries(p.specs ?? {}).map(([name, value]) => ({ name, value })),
    care: p.care ?? null,
    scale: p.scale ?? null,
    sizes: sizesOf(p),
    colours: p.colours.map((c) => {
      const facts = catalog.photos[`${p.item}/${c.photos[0]!.file}`];
      return { id: slugify(c.name), sides: facts ? shownSides(p, facts) : { across: null, up: null }, photos: c.photos.map((x) => photo(catalog, p, x)), model: catalog.models[modelKey(p.item, c.name)]?.bytes ? `/models/${modelKey(p.item, c.name)}.glb` : null };
    }),
    ratings,
    reviews: p.reviews,
  };
}

const longest = (s: { w: number; d: number; h: number }) => Math.max(s.w, s.d, s.h);
const rodOf = (catalog: Catalog, cm: number) => catalog.store.sizeClasses.find((c) => c.upTo === null || cm <= c.upTo)!.id;

/** A product in one colour, for places that show it without asking the engine. */
function shown(catalog: Catalog, item: number, colour: string) {
  const p = catalog.products.find((x) => x.item === item)!;
  const c = p.colours.find((x) => slugify(x.name) === colour)!;
  const first = c === p.colours[0];
  return { p, facts: { item, slug: p.slug, name: p.name, colour: first ? null : colour, price: cents(p.price), side: mm(longest(p.size)), rod: rodOf(catalog, longest(p.size)), photo: photo(catalog, p, c.photos[0]!) } };
}

/** Puts products on one floor at one scale. The unit is 1 cm, the floor is y = 0, up is negative. */
function stand(catalog: Catalog, entries: StandingEntry[]) {
  let x = 0;
  return entries.map((entry) => {
    const { p, facts } = shown(catalog, entry.item, entry.colour);
    const { w, h, box } = facts.photo;
    const [left, top, right, bottom] = entry.crop ?? box ?? [0, 0, 1, 1];
    const scale = facts.photo.mm! / 10 / w;
    const wide = (right - left) * w * scale;
    const high = (bottom - top) * h * scale;
    x += entry.gap ?? Math.max(1.2, Math.min(9, wide * 0.22));
    const at = x;
    x += wide;
    const r = (n: number) => Math.round(n * 1000) / 1000;
    return { ...facts, x: r(at), wide: r(wide), high: r(high), image: { x: r(at - left * w * scale), y: r(-bottom * h * scale), w: r(w * scale), h: r(h * scale) }, crop: Boolean(entry.crop), upright: p.size.h >= longest(p.size) };
  });
}

/** The products in a department's rod. Lamps that hang start at the upper edge. */
function row(catalog: Catalog, entries: StandingEntry[]) {
  const all = stand(catalog, entries);
  const high = Math.max(...all.map((i) => i.high)) * 1.1;
  const last = all[all.length - 1]!;
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    w: r(last.x + last.wide), h: r(high),
    items: all.map((i, n) => ({ src: i.photo.src, x: r(i.image.x), y: r(i.image.y + (entries[n]!.hang ? i.high - high : 0)), w: r(i.image.w), h: r(i.image.h) })),
  };
}

/** Room photos for the home page, each with the product it shows. */
const rooms = (catalog: Catalog) => catalog.rooms.map((r) => {
  const p = catalog.products.find((x) => x.item === r.item)!;
  const c = p.colours.find((x) => x.photos.some((h) => h.file === r.scene))!;
  const { photo: _, ...facts } = shown(catalog, r.item, slugify(c.name)).facts;
  return { ...facts, wide: r.rod, photo: photo(catalog, p, c.photos.find((h) => h.file === r.scene)!) };
});

/** Data for menus and page heads: names, counts, one photo for each category. */
export function shopFile(catalog: Catalog) {
  const { store, departments, products } = catalog;
  // Cents, mm and grams, as in the index.
  const { large, options } = store.delivery;
  const delivery = { large: { side: mm(large.side), g: large.kg * 1000 }, options: options.map((o) => ({ ...o, price: cents(o.price), freeFrom: o.freeFrom === null ? null : cents(o.freeFrom) })) };
  return {
    store: { name: store.name, tagline: store.tagline, description: store.description, url: store.url, email: store.email, currency: store.currency, returnsDays: store.returns.days, lowStock: store.lowStock, maxPerLine: store.maxPerLine, sizeClasses: store.sizeClasses.map((c) => ({ id: c.id, mm: c.upTo === null ? null : mm(c.upTo) })), delivery, promos: store.promos },
    makers: [...new Set(products.map((p) => (p.maker === "store" ? store.ownLabel : p.maker)))].sort(),
    products: products.length,
    sizes: store.sizeClasses.map((c) => products.filter((p) => rodOf(catalog, longest(p.size)) === c.id).length),
    lineup: stand(catalog, catalog.lineup),
    rooms: rooms(catalog),
    departments: departments.departments.map((d) => {
      const own = products.filter((p) => p.department === d.id);
      const sign = shown(catalog, d.sign.item, d.sign.colour).facts;
      return {
        id: d.id, name: d.name, short: d.short, line: d.line, count: own.length, rod: sign.rod, sign, row: row(catalog, d.row),
        categories: d.categories.map((c) => {
          const list = own.filter((p) => p.category === c.id);
          return { id: c.id, name: c.name, count: list.length, photo: list[0] ? photo(catalog, list[0], list[0].colours[0]!.photos[0]!) : null };
        }),
      };
    }),
  };
}

function write(path: string, data: unknown) {
  const text = JSON.stringify(data);
  if (existsSync(path) && readFileSync(path, "utf8") === text) return text.length;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return text.length;
}

export function buildCatalog({ draft = false, quiet = false } = {}): string[] {
  const start = performance.now();
  let read: ReturnType<typeof readCatalog>;
  try {
    read = readCatalog();
  } catch (error) {
    // A shared file such as departments.json: nothing else can be checked without it.
    const { message } = error as Error;
    return [message.startsWith("catalog") ? message : `catalog: a shared file has a field that is missing or wrong (${message})`];
  }
  const { catalog, problems } = read;
  const real = draft ? problems.filter((p) => !/photo ".*" is missing|does not exist/.test(p)) : problems;
  if (real.length) return real;
  const index = engineCatalog(catalog);
  const bytes = write("web/src/generated/catalog.json", index);
  write("web/src/generated/shop.json", shopFile(catalog));
  // A product that is gone must not keep its page.
  const pages = new Set(catalog.products.map((p) => `${p.slug}.json`));
  for (const old of existsSync("web/public/data/p") ? readdirSync("web/public/data/p") : []) if (!pages.has(old)) rmSync(join("web/public/data/p", old));
  for (const [i, p] of catalog.products.entries()) write(join("web/public/data/p", `${p.slug}.json`), productDetail(catalog, p, index.products[i]!.ratings));
  if (!quiet) console.log(`catalog ok: ${catalog.products.length} products, index ${(bytes / 1024).toFixed(0)} KB, ${Math.round(performance.now() - start)} ms`);
  return [];
}

if (import.meta.main) {
  if (process.argv.includes("--clean")) for (const p of ["web/src/generated", "web/public/data"]) rmSync(p, { recursive: true, force: true });
  const problems = buildCatalog({ draft: process.argv.includes("--draft") });
  if (problems.length) {
    console.error(problems.slice(0, 40).join("\n"));
    console.error(`\n${problems.length} problem${problems.length > 1 ? "s" : ""} in the catalogue.`);
    process.exit(1);
  }
}
