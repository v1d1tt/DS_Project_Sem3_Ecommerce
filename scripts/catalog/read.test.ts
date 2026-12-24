// @vitest-environment node
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { Departments, ModelFacts, PhotoFacts, Product, RoomEntry, StandingEntry } from "./files.ts";
import { checkDigit, readCatalog } from "./read.ts";

const tmp = mkdtempSync(join(tmpdir(), "catalog-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const numbered = (first: string) => Number(`${first}${checkDigit(first)}`);
const ITEM = numbered("19102");
const OTHER = numbered("19103");

const product = (item: number): Product => ({
  item, name: "Claw hammer", maker: "store", category: "hand-tools", price: 19, added: "2026-03-26", summary: "A hammer of {28cm} for nails.",
  description: "Drives a nail with one face and pulls it out with the claw. The handle is wood, so it takes the shock and feels warm in the hand.",
  highlights: ["Wood handle", "Steel head"], size: { w: 20, d: 7, h: 2 }, materials: ["steel"], attributes: { pieces: 1, grip: "wood" }, keywords: ["hammer", "nails", "claw"],
  colours: [{ name: "Black", family: "black", swatch: "#232321", stock: 3, photos: [{ file: "black-1", kind: "main" }, { file: "black-2", kind: "scene" }] }],
  reviews: [],
});

interface Files {
  departments: Departments; lineup: StandingEntry[]; rooms: RoomEntry[]; photos: PhotoFacts; models: ModelFacts;
  /** By "<department>/<slug>". A string is written as it is. */
  products: Record<string, Product | string>;
  /** Files in the folders of the photos and the models. */
  made: string[];
  /** Files of the catalogue with a text of their own. */
  raw: Record<string, string>;
}

const good = (): Files => ({
  departments: {
    attributes: {},
    departments: ["tools", "pets"].map((id) => ({
      id, name: id, short: id, line: "", sign: { item: ITEM, colour: "black" }, row: [],
      categories: [{ id: "hand-tools", name: "Hand tools", attributes: { pieces: null, grip: ["wood", "rubber"] } }],
    })),
  },
  lineup: [{ item: ITEM, colour: "black" }],
  rooms: [{ item: ITEM, scene: "black-2", rod: 3 }],
  photos: Object.fromEntries([ITEM, OTHER].flatMap((item) => [[`${item}/black-1`, { w: 1000, h: 100 }], [`${item}/black-2`, { w: 800, h: 600 }]])),
  models: {},
  products: { "tools/hammer": product(ITEM) },
  made: [ITEM, OTHER].flatMap((item) => [`photos/${item}/black-1.avif`, `photos/${item}/black-2.avif`]),
  raw: {},
});

function read(change: (files: Files) => void = () => undefined) {
  const files = good();
  change(files);
  const root = mkdtempSync(join(tmp, "c-"));
  const write = (path: string, text: string) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
  const json = (path: string, data: unknown) => write(path, typeof data === "string" ? data : JSON.stringify(data));
  const { departments, lineup, rooms, photos, models } = files;
  for (const [name, data] of Object.entries({ store: {}, synonyms: [], departments, lineup, rooms, photos, models })) json(`${name}.json`, data);
  for (const [path, data] of Object.entries(files.products)) json(`products/${path}.json`, data);
  for (const path of files.made) write(path, "x");
  for (const [path, text] of Object.entries(files.raw)) write(path, text);
  mkdirSync(join(root, "schema"));
  copyFileSync("catalog/schema/product.schema.json", join(root, "schema/product.schema.json"));
  return { root, ...readCatalog(root, join(root, "photos"), join(root, "models")) };
}

const hammer = (f: Files) => f.products["tools/hammer"] as Product;
const black = (f: Files) => hammer(f).colours[0]!;
/** A second product, with its own file. */
const second = (f: Files, change: Partial<Product>) => { f.products["tools/mallet"] = { ...product(OTHER), ...change }; };
const sizes = (price: number) => [{ name: "Small", price }, { name: "Large", price: 25 }];

describe("readCatalog", () => {
  it("has no problem with good files, and places each product", () => {
    const { catalog, problems } = read();
    expect(problems).toEqual([]);
    expect(catalog.products.map((p) => [p.department, p.slug])).toEqual([["tools", "hammer"]]);
  });

  const HAMMER = "products/tools/hammer.json";
  const MALLET = "products/tools/mallet.json";
  const mistakes: [string, string, RegExp, (f: Files) => void][] = [
    ["a file that is not JSON", MALLET, /this is not valid JSON/, (f) => { f.products["tools/mallet"] = "{"; }],
    ["a size of zero", MALLET, /\/size\/w must be > 0/, (f) => second(f, { size: { w: 0, d: 7, h: 2 } })],
    ["a price below zero", MALLET, /\/price must be > 0/, (f) => second(f, { price: -1 })],
    ["a price with three decimals", HAMMER, /price 19\.999 has more than two decimals/, (f) => { hammer(f).price = 19.999; }],
    ["an earlier price that is not higher", HAMMER, /"was" \(19\) must be higher than the price \(19\)/, (f) => { hammer(f).was = 19; }],
    ["an unknown material", MALLET, /allowed values: acrylic, aluminium/, (f) => second(f, { materials: ["cheese"] })],
    ["an unknown category", HAMMER, /category "saws" is not in tools\. Use one of: hand-tools/, (f) => { hammer(f).category = "saws"; delete hammer(f).attributes; }],
    ["a double item number", MALLET, /item number \d+ is used twice, also by .*hammer\.json/, (f) => second(f, { item: ITEM })],
    ["a file name that is in two departments", "products/pets/hammer.json", /the file name is used twice, also by .*tools\/hammer\.json/, (f) => { f.products["pets/hammer"] = product(OTHER); }],
    ["a file name that makes a bad address", "products/tools/Big Mallet.json", /Use small letters, digits and hyphens: big-mallet\.json/, (f) => { f.products["tools/Big Mallet"] = product(OTHER); }],
    ["two colours with one name", HAMMER, /two colours have the name black\. Each needs its own/, (f) => { hammer(f).colours.push({ ...black(f), name: "black" }); }],
    ["two sizes with one name", HAMMER, /two sizes have the name Small/, (f) => { hammer(f).sizes = [...sizes(19), { name: "Small", price: 30 }]; black(f).stock = [1, 1, 1]; }],
    ["a colour name with no letter", HAMMER, /a name in colours needs a letter or a digit/, (f) => { hammer(f).colours.push({ ...black(f), name: "???" }); }],
    ["a wrong last digit", MALLET, /has a wrong last digit\. It must be \d/, (f) => {
      const wrong = OTHER % 10 === 9 ? OTHER - 1 : OTHER + 1;
      second(f, { item: wrong });
      for (const n of [1, 2]) { f.photos[`${wrong}/black-${n}`] = f.photos[`${OTHER}/black-${n}`]!; f.made.push(`photos/${wrong}/black-${n}.avif`); }
    }],
    ["sizes and a shoe scale together", HAMMER, /use sizes or scale, not both/, (f) => { Object.assign(hammer(f), { sizes: sizes(19), scale: "eu-men" }); black(f).stock = [1, 1, 1, 1, 1, 1, 1]; }],
    ["a first size with another price", HAMMER, /the first size must have the price of the product/, (f) => { hammer(f).sizes = sizes(18); black(f).stock = [1, 1]; }],
    ["a word that sells", HAMMER, /"Perfect" sells instead of tells/, (f) => { hammer(f).highlights = ["Perfect grip", "Steel head"]; }],
    ["a plain measure", HAMMER, /"28 cm" is a plain measure/, (f) => { hammer(f).summary = "A hammer of 28 cm for nails."; }],
    ["an attribute of another category", HAMMER, /attribute "seats" is not used in hand-tools/, (f) => { hammer(f).attributes = { seats: 2 }; }],
    ["a value that is not a choice", HAMMER, /grip "glass" must be one of: wood, rubber/, (f) => { hammer(f).attributes = { grip: "glass" }; }],
    ["a number written as text", HAMMER, /pieces must be a number/, (f) => { hammer(f).attributes = { pieces: "two" }; }],
    ["a stock list for one size", HAMMER, /Black: stock needs 1 number$/, (f) => { black(f).stock = [1, 2]; }],
    ["one stock number for two sizes", HAMMER, /Black: stock needs 2 numbers, one for each size/, (f) => { hammer(f).sizes = sizes(19); }],
    ["a first photo that is not the main one", HAMMER, /the first photo must be the main photo/, (f) => { black(f).photos.reverse(); }],
    ["a photo that was not made", HAMMER, /photo "black-3" is missing\. Run: npm run photos/, (f) => { black(f).photos.push({ file: "black-3", kind: "angle" }); }],
    ["a photo file that is not there", HAMMER, /black-2\.avif does not exist/, (f) => { f.made = f.made.filter((m) => m !== `photos/${ITEM}/black-2.avif`); }],
    ["a main photo with another shape than the size", HAMMER, /the main photo has another shape than the size/, (f) => { f.photos[`${ITEM}/black-1`] = { w: 100, h: 2000 }; }],
    ["a room without its scene", "rooms.json", /product \d+ has no scene black-9/, (f) => { f.rooms[0]!.scene = "black-9"; }],
    ["a line-up colour that is not there", "lineup.json", /there is no product \d+ in the colour red/, (f) => { f.lineup[0]!.colour = "red"; }],
    ["a department sign that is not there", "departments.json, tools", /there is no product 100000 in the colour black/, (f) => { f.departments.departments[0]!.sign.item = 100000; }],
    ["a 3D model with no product", "models.json", /no product with a 3D model called 100000-black/, (f) => { f.models["100000-black"] = { bytes: 1 }; }],
    ["a 3D model with no file", "models.json", /\.glb does not exist\. Run: npm run models/, (f) => { black(f).model = "m"; f.models[`${ITEM}-black`] = { bytes: 1 }; }],
  ];
  it.each(mistakes)("gives one problem with the file name for %s", (_, file, sentence, change) => {
    const { root, problems } = read(change);
    expect(problems).toHaveLength(1);
    expect(problems[0]!.startsWith(`${join(root, file)}: `), problems[0]).toBe(true);
    expect(problems[0]).toMatch(sentence);
  });

  it("names a shared file that is not JSON", () => {
    expect(() => read((f) => { f.raw["departments.json"] = "{,"; })).toThrow(/departments\.json/);
  });
  it("tells about a product in a folder that is not a department", () => {
    expect(read((f) => { f.products["tool/mallet"] = product(OTHER); }).problems).toEqual([expect.stringMatching(/there is no department "tool"\. Use one of: /)]);
  });
});
