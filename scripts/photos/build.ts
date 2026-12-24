// npm run photos: makes the web photos for products that do not have them yet.
//   1. gets the original (from the source data set, or from catalog/originals/)
//   2. paints over the marks that catalog/retouch.json lists, with scripts/photos/retouch.ts
//   3. cuts main photos out of their white ground: with scripts/photos/cutout.py when uv is installed,
//      else with scripts/photos/cut.ts
//   4. writes AVIF files in two sizes to web/public/photos/<item>/
//   5. makes a tiny file of each main photo and room photo, for menus and lists
//   6. notes size, object box and mean colour in catalog/photos.json
// Options: --only <text in the path>  --encode (skip step 3 if the cutout is missing)
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, globSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { version } from "../engine/tools.ts";
import { CACHE, cutoutPath, cutPlain } from "./cut.ts";
import { retouch, type Mark } from "./retouch.ts";
import type { PhotoFacts, Product, ProductPhoto } from "../catalog/files.ts";

const SOURCE = "https://amazon-berkeley-objects.s3.us-east-1.amazonaws.com/images/original/";
const OUT = "web/public/photos";
const FACTS = "catalog/photos.json";
/** Long side in pixels and AVIF quality for each kind of photo: the large file and the small one. */
const SIZES = {
  main: { large: [960, 44], small: [480, 44] },
  scene: { large: [1040, 36], small: [480, 40] },
  angle: { large: [860, 40], small: [220, 40] },
  detail: { large: [860, 34], small: [220, 40] },
} as const;
const TINY = 240;

/** These have a white or open middle that belongs to the product. */
const SOLID = new Set(["clocks", "mirrors", "dinnerware", "wall-art", "rugs", "cushions", "towels-mats", "bedding", "pillows-throws", "pet-beds", "smart-shoes", "trainers", "sandals", "boots"]);

interface Job {
  key: string;
  item: number;
  category: string;
  family: string;
  photo: ProductPhoto;
}

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1]! : "";
const facts: PhotoFacts = existsSync(FACTS) ? (JSON.parse(readFileSync(FACTS, "utf8")) as PhotoFacts) : {};

const painted = JSON.parse(readFileSync("catalog/retouch.json", "utf8")) as Record<string, Mark[]>;
const marksOf = (photo: ProductPhoto) => painted[photo.source ?? ""];
/** Changes when the marks of a photo change, so that the photo is made again. */
const stampOf = (photo: ProductPhoto) => (marksOf(photo) ? createHash("sha256").update(JSON.stringify(marksOf(photo))).digest("hex").slice(0, 8) : undefined);

/** Own photos by <item>/<file>. A photo that is newer than its web files is made again. */
const own = new Map(globSync("catalog/originals/*/*.*").map((path) => [path.split(/[\\/]/).slice(-2).join("/").replace(/\.\w+$/, ""), path]));
const changed = (key: string) => own.has(key) && statSync(own.get(key)!).mtimeMs > statSync(join(OUT, `${key}.avif`)).mtimeMs;

const jobs: Job[] = [];
for (const path of globSync("catalog/products/*/*.json").sort()) {
  if (!path.includes(only)) continue;
  const p = JSON.parse(readFileSync(path, "utf8")) as Product;
  for (const c of p.colours) for (const photo of c.photos) {
    const key = `${p.item}/${photo.file}`;
    if (facts[key] && facts[key].cut === photo.cut && facts[key].retouch === stampOf(photo) && existsSync(join(OUT, `${key}.avif`)) && existsSync(join(OUT, `${key}-s.avif`)) && !changed(key)) continue;
    jobs.push({ key, item: p.item, category: p.category, family: c.family, photo });
  }
}

async function pool<T>(list: T[], width: number, work: (x: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: width }, async () => { while (next < list.length) await work(list[next++]!); }));
}

const fetchedOf = (j: Job) => own.get(j.key) ?? (j.photo.source ? join(CACHE, "original", j.photo.source.replace("/", "-")) : null);
/** The source photo, without its ending, and with the stamp of its marks. */
const nameOf = (j: Job) => `${j.photo.source!.replace(/\.\w+$/, "")}${stampOf(j.photo) ? `-${stampOf(j.photo)}` : ""}`;
const originalOf = (j: Job) => (stampOf(j.photo) ? join(CACHE, "retouched", `${nameOf(j).replace("/", "-")}.png`) : fetchedOf(j)!);
const cutoutOf = (j: Job) => cutoutPath(own.has(j.key) || !j.photo.source ? j.key : nameOf(j), j.photo.cut);

/** Fetches a file and tries again when the connection breaks. */
async function get(url: string, tries = 4): Promise<Buffer> {
  for (let n = 1; ; n++) {
    try {
      const reply = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (reply.ok) return Buffer.from(await reply.arrayBuffer());
      if (reply.status < 500 || n === tries) throw new Error(`${reply.status} for ${url}`);
    } catch (error) {
      if (n === tries) throw new Error(`could not fetch ${url}`, { cause: error });
    }
    await new Promise((r) => setTimeout(r, 400 * 2 ** n));
  }
}

async function download() {
  mkdirSync(join(CACHE, "original"), { recursive: true });
  await pool(jobs, 10, async (j) => {
    const to = fetchedOf(j);
    if (!to) throw new Error(`${j.key}: no original. Put a photo at catalog/originals/${j.key}.jpg`);
    if (existsSync(to)) return;
    writeFileSync(to, await get(SOURCE + j.photo.source));
  });
}

async function paint() {
  for (const j of jobs) if (stampOf(j.photo) && !existsSync(originalOf(j))) await retouch(fetchedOf(j)!, originalOf(j), marksOf(j.photo)!);
}

async function cutouts() {
  const old = (j: Job) => own.has(j.key) && existsSync(cutoutOf(j)) && statSync(own.get(j.key)!).mtimeMs > statSync(cutoutOf(j)).mtimeMs;
  const list = jobs.filter((j) => j.photo.kind === "main" && (!existsSync(cutoutOf(j)) || old(j)));
  if (!list.length || args.includes("--encode")) return;
  for (const j of list) rmSync(cutoutOf(j), { force: true });
  if (!version("uv")) {
    for (const j of list) {
      const problem = await cutPlain(originalOf(j), cutoutOf(j));
      if (problem) throw new Error(`${originalOf(j)}: ${problem} Or install uv (https://docs.astral.sh/uv): then a model finds the product.`);
    }
    return;
  }
  const file = join(CACHE, "jobs.json");
  writeFileSync(file, JSON.stringify(list.map((j) => ({ in: originalOf(j), out: cutoutOf(j), mode: j.photo.cut ?? (j.family === "clear" ? "glass" : SOLID.has(j.category) ? "solid" : "object") }))));
  execFileSync("uv", ["run", "-q", "scripts/photos/cutout.py", file], { stdio: "inherit", env: { ...process.env, OMP_NUM_THREADS: "4" } });
}

async function encode(j: Job) {
  const main = j.photo.kind === "main";
  const from = main ? cutoutOf(j) : originalOf(j);
  if (!existsSync(from)) return;
  const to = join(OUT, j.key);
  mkdirSync(dirname(to), { recursive: true });
  const { large, small } = SIZES[j.photo.kind];
  // Angle photos on white lose their empty border, so the product fills the frame.
  const base = main ? sharp(from) : sharp(from).trim({ background: "#ffffff", threshold: 12 }).flatten({ background: "#ffffff" });
  const buffer = await base.resize(large[0], large[0], { fit: "inside", withoutEnlargement: true }).png({ compressionLevel: 1 }).toBuffer();
  const image = sharp(buffer);
  const { width: w, height: h } = await image.metadata();
  await image.clone().avif({ quality: large[1], effort: 5 }).toFile(`${to}.avif`);
  rmSync(`${to}-t.avif`, { force: true });
  await image.clone().resize(small[0], small[0], { fit: "inside", withoutEnlargement: true }).avif({ quality: small[1], effort: 5 }).toFile(`${to}-s.avif`);
  const flat = await image.clone().resize(1, 1, { fit: "fill" }).ensureAlpha().raw().toBuffer();
  const tone = `#${[...flat.subarray(0, 3)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  const box = main ? (JSON.parse(readFileSync(`${from}.json`, "utf8")) as { box: [number, number, number, number] }).box : undefined;
  facts[j.key] = { w: w!, h: h!, ...(box ? { box } : {}), tone, ...(j.photo.cut ? { cut: j.photo.cut } : {}), ...(stampOf(j.photo) ? { retouch: stampOf(j.photo) } : {}) };
}

console.log(`${jobs.length} photos to make`);
await download();
console.log("originals ready");
await paint();
await cutouts();
sharp.concurrency(2);
let bytes = 0;
await pool(jobs, Math.max(2, Math.floor(availableParallelism() / 2) - 1), async (j) => {
  await encode(j);
  for (const f of [`${j.key}.avif`, `${j.key}-s.avif`]) if (existsSync(join(OUT, f))) bytes += statSync(join(OUT, f)).size;
});
const tiny = globSync("catalog/products/*/*.json").flatMap((path) => { const p = JSON.parse(readFileSync(path, "utf8")) as Product; return p.colours.flatMap((c) => c.photos.filter((x) => x.kind === "main" || x.kind === "scene").map((x) => join(OUT, `${p.item}/${x.file}`))); }).filter((f) => existsSync(`${f}.avif`) && !existsSync(`${f}-t.avif`));
await pool(tiny, Math.max(2, Math.floor(availableParallelism() / 2) - 1), async (f) => { await sharp(`${f}.avif`).resize(TINY, TINY, { fit: "inside", withoutEnlargement: true }).avif({ quality: 46, effort: 5 }).toFile(`${f}-t.avif`); });
const keep = new Set(globSync("catalog/products/*/*.json").flatMap((path) => { const p = JSON.parse(readFileSync(path, "utf8")) as Product; return p.colours.flatMap((c) => c.photos.map((x) => `${p.item}/${x.file}`)); }));
writeFileSync(FACTS, `{\n${Object.keys(facts).filter((k) => keep.has(k)).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(facts[k])}`).join(",\n")}\n}\n`);
console.log(`done: ${jobs.length} photos, ${tiny.length} tiny files, ${(bytes / 1048576).toFixed(1)} MB`);
