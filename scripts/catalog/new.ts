// npm run new:product: adds one product to the store. It asks for what it needs. With options it asks for nothing:
//   npm run new:product -- --name "Oak step stool" --category stools-benches --price 39 --size 40x30x22 \
//     --colour "Natural oak" --materials hardwood --photo ~/Desktop/stool.jpg --summary "…" --description "…"
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { extname, join } from "node:path";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { cutPlain, cutoutPath } from "../photos/cut.ts";
import { buildCatalog } from "./build.ts";
import { slugify, type Category, type Departments, type Product } from "./files.ts";
import { checkDigit, readCatalog } from "./read.ts";

const { catalog } = readCatalog();
const { departments } = catalog.departments as Departments;
const allowed = (JSON.parse(readFileSync("catalog/schema/product.schema.json", "utf8")) as { properties: { materials: { items: { enum: string[] } } } }).properties.materials.items.enum;
const places = departments.flatMap((department) => department.categories.map((category) => ({ department, category })));

type Answer<T> = { value: T } | { problem: string };
const good = <T>(value: T): Answer<T> => ({ value });
const bad = (problem: string): Answer<never> => ({ problem });

/** Each question: the option, the words, and how to read the answer. */
const read = {
  name: (text: string): Answer<string> => {
    if (text.length < 3 || text.length > 48) return bad("Use 3 to 48 letters.");
    return catalog.products.some((p) => p.slug === slugify(text)) ? bad("There is a product with this name.") : good(text);
  },
  category: (text: string): Answer<(typeof places)[number]> => {
    const word = text.toLowerCase();
    const exact = places.find((p) => p.category.id === word);
    const like = exact ? [exact] : places.filter((p) => `${p.category.id} ${p.category.name} ${p.department.name}`.toLowerCase().includes(word));
    if (like.length === 1) return good(like[0]!);
    const list = (like.length ? like : places).map((p) => p.category.id).join(", ");
    return bad(like.length ? `Which one? ${list}` : `There is no such category. Use one of: ${list}`);
  },
  price: (text: string): Answer<number> => (/^\d+(\.\d{1,2})?$/.test(text) && Number(text) > 0 ? good(Number(text)) : bad("Write dollars, for example 39 or 39.50.")),
  size: (text: string): Answer<Product["size"]> => {
    const [w, d, h, ...more] = text.toLowerCase().replaceAll("cm", "").split(/\s*[x×]\s*|\s+/).map(Number);
    return w! > 0 && d! > 0 && h! > 0 && !more.length ? good({ w: w!, d: d!, h: h! }) : bad("Write three numbers in cm: width x depth x height, for example 40x30x22.");
  },
  colour: (text: string): Answer<string> => (slugify(text) ? good(text) : bad("Write a name, for example Natural oak.")),
  materials: (text: string): Answer<string[]> => {
    const list = text.toLowerCase().split(",").map((m) => m.trim()).filter(Boolean);
    const wrong = list.filter((m) => !allowed.includes(m));
    return !list.length || wrong.length ? bad(`${wrong.length ? `${wrong.join(", ")}: not in the list. ` : ""}Use: ${allowed.join(", ")}`) : good([...new Set(list)]);
  },
  photo: (text: string): Answer<string> => {
    // A file dropped on the terminal comes with quotes or backslashes.
    const path = text.replace(/^(['"])(.*)\1$/, "$2").replaceAll("\\ ", " ").replace(/^~(?=\/)/, process.env.HOME ?? "~");
    return existsSync(path) ? good(path) : bad(`There is no file ${path}.`);
  },
  summary: (text: string): Answer<string> => (text.length >= 10 && text.length <= 130 ? good(text) : bad(`Use 10 to 130 letters. This has ${text.length}.`)),
  description: (text: string): Answer<string> => (text.length >= 100 && text.length <= 520 ? good(text) : bad(`Use 100 to 520 letters. This has ${text.length}.`)),
};
const ASK: Record<keyof typeof read, string> = {
  name: "Name", category: "Category, or a word from it", price: "Price in dollars", size: "Size in cm, width x depth x height", colour: "Name of the colour",
  materials: "Materials, with commas between them", photo: "Photo on a white ground (drop the file here)", summary: "What it is, in one sentence", description: "Description, 100 letters or more",
};

let values: Record<string, unknown> = {};
const lines = stdin.isTTY ? createInterface({ input: stdin, output: stdout }) : null;
async function ask<K extends keyof typeof read>(key: K): Promise<Extract<ReturnType<(typeof read)[K]>, { value: unknown }>["value"]> {
  let text = values[key] as string | undefined;
  for (;;) {
    if (text === undefined) {
      if (!lines) throw new Error(`Give --${key}: ${ASK[key]}.`);
      text = await lines.question(`${ASK[key]}: `);
    }
    const answer = read[key](text.trim()) as Answer<never>;
    if ("value" in answer) return answer.value;
    if (!lines) throw new Error(`--${key}: ${answer.problem}`);
    console.log(`  ${answer.problem}`);
    text = undefined;
  }
}

/** The next free number: two digits department, one digit category, two running digits, one check digit. */
function nextItem(category: Category): number {
  const items = catalog.products.filter((p) => p.category === category.id).map((p) => p.item);
  const free = Math.floor(Math.max(...items) / 10) + 1;
  if (!items.length || free % 100 === 0) throw new Error(`Choose an item number for ${category.name} by hand: the running numbers are used up.`);
  return free * 10 + checkDigit(String(free));
}

/** The mean colour of a cut-out, and the colour group that the filter uses. */
async function colourOf(cutout: string): Promise<{ swatch: string; family: string }> {
  const { data } = await sharp(cutout).resize(64, 64, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]! > 200) { for (let c = 0; c < 3; c++) sum[c]! += data[i + c]!; sum[3]!++; }
  const [r, g, b] = sum.slice(0, 3).map((v) => Math.round(v / Math.max(1, sum[3]!))) as [number, number, number];
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const light = (high + low) / 510;
  const strong = high === low ? 0 : (high - low) / (255 - Math.abs(high + low - 255));
  const hue = high === low ? 0 : (60 * (high === r ? (g - b) / (high - low) : high === g ? 2 + (b - r) / (high - low) : 4 + (r - g) / (high - low)) + 360) % 360;
  const family = light < 0.14 ? "black" : light > 0.92 ? "white" : strong < 0.12 ? (light > 0.8 ? "white" : "grey")
    : hue < 50 && hue >= 12 ? (light > 0.7 ? "beige" : light < 0.5 || strong < 0.5 ? "brown" : "orange")
    : hue < 12 || hue >= 345 ? "red" : hue < 70 ? "yellow" : hue < 170 ? "green" : hue < 255 ? "blue" : hue < 295 ? "purple" : "pink";
  return { swatch: `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`, family };
}

try {
  ({ values } = parseArgs({ options: Object.fromEntries(Object.keys(read).map((k) => [k, { type: "string" as const }])) }));
  const name = await ask("name");
  const { department, category } = await ask("category");
  const price = await ask("price");
  const size = await ask("size");
  const materials = await ask("materials");
  const colour = await ask("colour");
  const photo = await ask("photo");
  const summary = await ask("summary");
  const description = await ask("description");
  lines?.close();

  const item = nextItem(category);
  const slug = slugify(name);
  const file = `${slugify(colour)}-1`;
  const original = join("catalog/originals", String(item), `${file}${extname(photo).toLowerCase()}`);
  mkdirSync(join("catalog/originals", String(item)), { recursive: true });
  copyFileSync(photo, original);
  const cutout = cutoutPath(`${item}/${file}`);
  const problem = await cutPlain(original, cutout);
  if (problem) throw new Error(`${photo}: ${problem}`);

  const words = [...name.split(/\s+/), ...category.name.split(/\s+/), ...materials].map((w) => w.toLowerCase()).filter((w) => w.length > 3);
  const product: Product = {
    item, name, maker: "store", category: category.id, price, added: new Date().toISOString().slice(0, 10), summary, description,
    highlights: [`{${size.w}cm} wide, {${size.d}cm} deep and {${size.h}cm} high`, `Made of ${materials.join(" and ")}`],
    size, materials, keywords: [...new Set([name.toLowerCase(), ...words])].slice(0, 10),
    colours: [{ name: colour, ...(await colourOf(cutout)), stock: 12, photos: [{ file, kind: "main" }] }], reviews: [],
  };
  const path = join("catalog/products", department.id, `${slug}.json`);
  writeFileSync(path, `${JSON.stringify(product, null, 2)}\n`);
  execFileSync("node", ["scripts/photos/build.ts", "--only", `/${slug}.json`], { stdio: ["ignore", "ignore", "inherit"] });

  const problems = buildCatalog({ quiet: true });
  if (problems.length) {
    console.error(`${name} is written to ${path}, but something is still to do:\n${problems.join("\n")}`);
    process.exitCode = 1;
  } else {
    const more = Object.keys(category.attributes);
    console.log(`\n${name} is in the store.\n  File  ${path}\n  Page  http://localhost:5173/p/${slug} (when npm start runs)\n\nThe file can hold more: colours, sizes, photos, specs${more.length ? `, and for ${category.name.toLowerCase()}: ${more.join(", ")}` : ""}. The editor completes the fields.`);
  }
} catch (error) {
  lines?.close();
  console.error((error as Error).message);
  process.exitCode = 1;
}
