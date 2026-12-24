// Reads catalog/ and checks every rule. A problem names the file and says what to change.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { Ajv } from "ajv";
import type { Departments, StandingEntry, PhotoFacts, RoomEntry, ModelFacts, PlacedProduct, Product, StoreFile } from "./files.ts";
import { SHOE_SIZES, modelKey, slugify } from "./files.ts";
import { shownWidth } from "./scale.ts";

export interface Catalog {
  store: StoreFile;
  departments: Departments;
  synonyms: string[][];
  lineup: StandingEntry[];
  rooms: RoomEntry[];
  photos: PhotoFacts;
  models: ModelFacts;
  products: PlacedProduct[];
}

function json<T>(path: string): T {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch (error) {
    throw new Error(`${path}: this is not valid JSON (${(error as Error).message})`);
  }
}

/** Words that sell instead of tell. The shop does not use them. */
const HYPE = /\b(perfect|stunning|amazing|elevate|luxurious|premium|versatile|sleek|timeless|vibrant|must-have|effortless|exquisite|seamless|game[- ]chang\w+|best in class)\b/i;
/** A measure typed as plain text would not follow the cm and inch switch. */
const RAW_MEASURE = /\b\d+([.,]\d+)?\s?(cm|mm|m|kg|g|inch(es)?|in(?! [a-z])|ft|feet|lbs?|oz|l|ml|litres?)\b(?![^{]*})/i;
const TOKEN = /\{(\d+(?:\.\d+)?)(cm|kg|L)\}/g;

/** What is wrong with the words of a text. */
export function wording(text: string): string[] {
  const hype = text.match(HYPE);
  const raw = text.replace(TOKEN, "").match(RAW_MEASURE);
  return [
    ...(hype ? [`"${hype[0]}" sells instead of tells. Say what the product does`] : []),
    ...(raw ? [`"${raw[0]}" is a plain measure. Write a token, for example {28cm}, {2.5kg} or {0.4L}`] : []),
  ];
}

/** The last digit of an item number guards against typing mistakes (Luhn). */
export function checkDigit(first: string): number {
  let sum = 0;
  [...first].reverse().forEach((c, i) => {
    const d = Number(c) * (i % 2 ? 1 : 2);
    sum += d > 9 ? d - 9 : d;
  });
  return (10 - (sum % 10)) % 10;
}

export function readCatalog(root = "catalog", photosRoot = "web/public/photos", modelsRoot = "web/public/models"): { catalog: Catalog; problems: string[] } {
  const store = json<StoreFile>(join(root, "store.json"));
  const departments = json<Departments>(join(root, "departments.json"));
  const synonyms = json<string[][]>(join(root, "synonyms.json"));
  const lineup = json<StandingEntry[]>(join(root, "lineup.json"));
  const rooms = json<RoomEntry[]>(join(root, "rooms.json"));
  const photosFile = join(root, "photos.json");
  const photos = existsSync(photosFile) ? json<PhotoFacts>(photosFile) : {};
  const modelsFile = join(root, "models.json");
  const models = existsSync(modelsFile) ? json<ModelFacts>(modelsFile) : {};
  const valid = new Ajv({ allErrors: true, allowUnionTypes: true, strictTypes: false }).compile<Product>(json<object>(join(root, "schema/product.schema.json")));

  const problems: string[] = [];
  const products: PlacedProduct[] = [];
  const items = new Map<number, string>();
  const slugs = new Map<string, string>();

  const folders = existsSync(join(root, "products")) ? readdirSync(join(root, "products")).filter((f) => !f.startsWith(".")) : [];
  for (const folder of folders) {
    if (!departments.departments.some((d) => d.id === folder)) problems.push(`${join(root, "products", folder)}: there is no department "${folder}". Use one of: ${departments.departments.map((d) => d.id).join(", ")}`);
  }
  for (const department of departments.departments) {
    const dir = join(root, "products", department.id);
    if (!existsSync(dir)) continue;
    const categories = new Map(department.categories.map((c) => [c.id, c]));
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const path = join(dir, file);
      const say = (text: string) => problems.push(`${path}: ${text}`);
      let p: Product;
      try {
        p = json<Product>(path);
      } catch (error) {
        problems.push((error as Error).message);
        continue;
      }
      if (!valid(p)) {
        for (const e of valid.errors ?? []) {
          const { allowedValues, additionalProperty } = e.params as { allowedValues?: string[]; additionalProperty?: string };
          say(additionalProperty ? `there is no field "${additionalProperty}"${e.instancePath ? ` in ${e.instancePath}` : ""}` : `${e.instancePath || "product"} ${e.message ?? "is wrong"}${allowedValues ? `: ${allowedValues.join(", ")}` : ""}`);
        }
        continue;
      }
      const slug = basename(file, ".json");
      const category = categories.get(p.category);
      if (!category) say(`category "${p.category}" is not in ${department.id}. Use one of: ${[...categories.keys()].join(", ")}`);
      if (slug !== slugify(slug)) say(`the file name is the address of the product. Use small letters, digits and hyphens: ${slugify(slug) || slugify(p.name)}.json`);
      if (slugs.has(slug)) say(`the file name is used twice, also by ${slugs.get(slug)}`);
      if (items.has(p.item)) say(`item number ${p.item} is used twice, also by ${items.get(p.item)}`);
      slugs.set(slug, path);
      items.set(p.item, path);
      const digits = String(p.item);
      if (checkDigit(digits.slice(0, -1)) !== Number(digits.at(-1))) say(`item number ${p.item} has a wrong last digit. It must be ${checkDigit(digits.slice(0, -1))}`);

      for (const price of [p.price, p.was, ...(p.sizes ?? []).map((s) => s.price)]) {
        if (price !== undefined && Math.abs(price * 100 - Math.round(price * 100)) > 1e-6) say(`price ${price} has more than two decimals`);
      }
      if (p.was !== undefined && p.was <= p.price) say(`"was" (${p.was}) must be higher than the price (${p.price})`);
      if (p.sizes && p.scale) say("use sizes or scale, not both");
      if (p.sizes && p.sizes[0]!.price !== p.price) say("the first size must have the price of the product");

      const texts = [p.name, p.summary, p.description, p.care ?? "", ...p.highlights, ...Object.values(p.specs ?? {}), ...p.reviews.flatMap((r) => [r.title, r.text])];
      texts.flatMap(wording).forEach(say);

      for (const [id, value] of Object.entries(p.attributes ?? {})) {
        const choices = category?.attributes[id];
        if (choices === undefined) say(`attribute "${id}" is not used in ${p.category}`);
        else if (Array.isArray(choices) && !choices.includes(String(value))) say(`${id} "${value}" must be one of: ${choices.join(", ")}`);
        else if (choices === null && typeof value !== "number") say(`${id} must be a number`);
      }

      for (const [what, names] of [["colours", p.colours], ["sizes", p.sizes ?? []]] as const) {
        const ids = names.map((n) => slugify(n.name));
        const twice = names.find((_, i) => ids.indexOf(ids[i]!) !== i);
        if (twice) say(`two ${what} have the name ${twice.name}. Each needs its own`);
        if (ids.includes("")) say(`a name in ${what} needs a letter or a digit`);
      }

      const sizeCount = p.scale ? SHOE_SIZES[p.scale].length : (p.sizes?.length ?? 1);
      for (const colour of p.colours) {
        const stock = Array.isArray(colour.stock) ? colour.stock.length : 1;
        if (stock !== sizeCount) say(`${colour.name}: stock needs ${sizeCount} number${sizeCount > 1 ? "s, one for each size" : ""}`);
        if (colour.photos[0]!.kind !== "main") say(`${colour.name}: the first photo must be the main photo`);
        for (const photo of colour.photos) {
          const key = `${p.item}/${photo.file}`;
          if (!photos[key]) say(`${colour.name}: photo "${photo.file}" is missing. Run: npm run photos`);
          else if (!existsSync(join(photosRoot, `${key}.avif`))) say(`${colour.name}: ${join(photosRoot, `${key}.avif`)} does not exist`);
          else if (photo.kind === "main" && shownWidth(p, photos[key]) === null) say(`${colour.name}: the main photo has another shape than the size. Check the size, or add "photoWidth": the width in cm of what the photo shows`);
        }
      }
      products.push({ ...p, slug, department: department.id, path });
    }
  }
  for (const r of rooms) {
    const photos = products.find((p) => p.item === r.item)?.colours.flatMap((c) => c.photos) ?? [];
    if (!photos.some((p) => p.file === r.scene && p.kind === "scene")) problems.push(`${join(root, "rooms.json")}: product ${r.item} has no scene ${r.scene}`);
  }
  const shown = [...departments.departments.flatMap((d) => [d.sign, ...d.row].map((s) => ({ ...s, file: `departments.json, ${d.id}` }))), ...lineup.map((l) => ({ ...l, file: "lineup.json" }))];
  for (const s of shown) {
    const p = products.find((x) => x.item === s.item);
    if (!p?.colours.some((c) => slugify(c.name) === s.colour)) problems.push(`${join(root, s.file)}: there is no product ${s.item} in the colour ${s.colour}`);
  }
  const known = new Set(products.flatMap((p) => p.colours.filter((c) => c.model).map((c) => modelKey(p.item, c.name))));
  for (const [key, model] of Object.entries(models)) {
    if (!known.has(key)) problems.push(`${modelsFile}: there is no product with a 3D model called ${key}. Take the line out, and its file in ${modelsRoot}`);
    else if (!model.bytes || !existsSync(join(modelsRoot, `${key}.glb`))) problems.push(`${modelsFile}: ${join(modelsRoot, `${key}.glb`)} does not exist. Run: npm run models`);
  }
  return { catalog: { store, departments, synonyms, lineup, rooms, photos, models, products }, problems };
}
