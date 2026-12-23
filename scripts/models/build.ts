// npm run models: makes the web 3D models that catalog/models.json asks for and that do not exist yet.
//   1. gets the original .glb from the source data set
//   2. checks its size against the size of the product
//   3. makes it small: joins points, thins out very fine meshes, WebP textures, short numbers
//   4. writes web/public/models/<item>-<colour id>.glb and notes bytes, size and triangles
// Options: --only <text in the name>
import { existsSync, mkdirSync, readFileSync, writeFileSync, globSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { getBounds, NodeIO, type Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, quantize, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { modelKey, type ModelFacts, type Product } from "../catalog/files.ts";

const SOURCE = "https://amazon-berkeley-objects.s3.us-east-1.amazonaws.com/3dmodels/";
const CACHE = ".cache/models";
const OUT = "web/public/models";
const FACTS = "catalog/models.json";
const MAX_ONE = 700 * 1024;
const MAX_ALL = 16 * 1048576;
/** How far a side of a model may be from the size in the catalogue. */
const OFF = 0.06;
/** Tried in turn until the file is small enough: triangles, texture side in pixels, WebP quality, error limit of the simplify step. */
const STEPS = [[25_000, 1024, 75, 0.001], [25_000, 768, 70, 0.003], [20_000, 768, 70, 0.003], [20_000, 512, 70, 0.003]] as const;

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1]! : "";
const facts = JSON.parse(readFileSync(FACTS, "utf8")) as ModelFacts;
const products = globSync("catalog/products/*/*.json").map((path) => JSON.parse(readFileSync(path, "utf8")) as Product);

/** Fetches a file into the cache and tries again when the connection breaks. */
async function get(path: string, to: string, tries = 4): Promise<Buffer> {
  if (existsSync(to)) return readFileSync(to);
  for (let n = 1; ; n++) {
    try {
      const reply = await fetch(SOURCE + path, { signal: AbortSignal.timeout(90_000), redirect: "error" });
      if (!reply.ok) throw new Error(`${reply.status} for ${path}`);
      const data = Buffer.from(await reply.arrayBuffer());
      writeFileSync(to, data);
      return data;
    } catch (error) {
      if (n === tries) throw new Error(`could not fetch ${path}`, { cause: error });
    }
    await new Promise((r) => setTimeout(r, 400 * 2 ** n));
  }
}

/** The data set's table of models: id to file path. */
async function paths() {
  const table = gunzipSync(await get("metadata/3dmodels.csv.gz", join(CACHE, "3dmodels.csv.gz"))).toString("utf8");
  return new Map(table.split("\n").map((line) => line.split(",") as [string, string]));
}

const triangles = (doc: Document) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ?? p.getAttribute("POSITION")!).getCount() / 3, 0);

async function shrink(io: NodeIO, original: Uint8Array, [most, side, quality, error]: (typeof STEPS)[number]) {
  const doc = await io.readBinary(original);
  await doc.transform(dedup(), prune(), weld());
  const count = triangles(doc);
  // The error limit (a part of the radius, at most 0.3%) keeps the change too small to see.
  if (count > most) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: most / count, error }), prune());
  const images = { encoder: sharp, targetFormat: "webp" as const, resize: [side, side] as [number, number] };
  // Normal maps keep a higher quality, else flat faces show blocks.
  await doc.transform(textureCompress({ ...images, slots: /^normalTexture$/, quality: quality + 8 }), textureCompress({ ...images, slots: /^(?!normalTexture$)/, quality }), quantize({ quantizeNormal: 8 }));
  return { data: await io.writeBinary(doc), triangles: triangles(doc) };
}

async function make(io: NodeIO, table: Map<string, string>, key: string) {
  const product = products.find((p) => p.colours.some((c) => modelKey(p.item, c.name) === key));
  const id = product?.colours.find((c) => modelKey(product.item, c.name) === key)!.model;
  if (!product || !id) throw new Error(`${key}: no product has a 3D model with this name`);
  if (product.sizes || product.scale) throw new Error(`${key}: the product has sizes, so one model cannot show its true size`);
  const path = table.get(id);
  if (!path || !/^\w\/\w+\.glb$/.test(path)) throw new Error(`${key}: model ${id} is not in the data set`);
  const original = await get(`original/${path}`, join(CACHE, `${id}.glb`));

  const source = await io.readBinary(original);
  const { min, max } = getBounds(source.getRoot().getDefaultScene() ?? source.getRoot().listScenes()[0]!);
  // glTF is in metres. x is the width, y the height, z the depth.
  const [w, h, d] = [0, 1, 2].map((i) => Math.round((max[i]! - min[i]!) * 1000)) as [number, number, number];
  const size = { w, d, h };
  for (const s of ["w", "d", "h"] as const) {
    const want = product.size[s] * 10;
    if (Math.abs(size[s] - want) > want * OFF) throw new Error(`${key}: the model is ${w} × ${d} × ${h} mm, the product ${product.size.w} × ${product.size.d} × ${product.size.h} cm. Do not use this model`);
  }

  for (const step of STEPS) {
    const small = await shrink(io, original, step);
    if (small.data.byteLength > MAX_ONE) continue;
    writeFileSync(join(OUT, `${key}.glb`), small.data);
    facts[key] = { bytes: small.data.byteLength, mm: size, triangles: small.triangles };
    console.log(`${key}: ${(small.data.byteLength / 1024).toFixed(0)} KB, ${small.triangles} triangles`);
    return;
  }
  throw new Error(`${key}: the model stays larger than ${MAX_ONE / 1024} KB`);
}

const jobs = Object.keys(facts).filter((key) => key.includes(only) && !(facts[key]!.bytes && existsSync(join(OUT, `${key}.glb`))));
const problems: string[] = [];
if (jobs.length) {
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  await MeshoptSimplifier.ready;
  sharp.concurrency(4);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const table = await paths();
  for (const key of jobs) await make(io, table, key).catch((error: unknown) => problems.push((error as Error).message));
  writeFileSync(FACTS, `{\n${Object.keys(facts).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(facts[k])}`).join(",\n")}\n}\n`);
}
const total = Object.values(facts).reduce((n, f) => n + (f.bytes ?? 0), 0);
if (total > MAX_ALL) problems.push(`All models together are ${(total / 1048576).toFixed(1)} MB. The limit is ${MAX_ALL / 1048576} MB`);
console.log(`${jobs.length} models to make, ${Object.keys(facts).length} wanted, ${(total / 1048576).toFixed(1)} MB in all`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
