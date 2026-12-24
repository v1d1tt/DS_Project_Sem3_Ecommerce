// @vitest-environment node
// Runs npm run new:product in a copy of the shop's folders, so the real ones stay as they are.
import { spawn } from "node:child_process";
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, expect, it } from "vitest";

let shop: string;
const PRODUCT = "catalog/products/furniture/oak-step-stool.json";
beforeAll(async () => {
  shop = mkdtempSync(join(tmpdir(), "new-product-"));
  cpSync("catalog", join(shop, "catalog"), { recursive: true, filter: (path) => !path.includes("originals") });
  mkdirSync(join(shop, "web/public/photos"), { recursive: true });
  for (const item of readdirSync("web/public/photos")) symlinkSync(resolve("web/public/photos", item), join(shop, "web/public/photos", item));
  for (const link of ["scripts", "web/public/models"]) symlinkSync(resolve(link), join(shop, link));
  const picture = (ground: string) => sharp({ create: { width: 400, height: 300, channels: 3, background: ground } }).composite([{ input: { create: { width: 260, height: 160, channels: 3, background: "#b08050" } } }]).jpeg();
  await picture("#ffffff").toFile(join(shop, "stool.jpg"));
  await picture("#8899aa").toFile(join(shop, "grey.jpg"));
  writeFileSync(join(shop, "text.jpg"), "this is no photo");
}, 60_000);
afterAll(() => rmSync(shop, { recursive: true, force: true }));

const ANSWERS = {
  name: "Oak step stool", category: "stools-benches", price: "39", size: "40x30x25", colour: "Natural oak", materials: "hardwood", photo: "stool.jpg",
  summary: "A low stool for the top shelf.", description: "Stand on it to reach the top shelf, or sit on it to tie a shoe. The feet do not slide on a smooth floor, and one hand lifts it.",
};
/** What a run could leave behind. */
const files = () => globSync(["catalog/**/*.*", "web/public/photos/*", ".cache/**/*.*"], { cwd: shop }).sort();
function run(change: Partial<typeof ANSWERS> = {}, during?: (stop: () => void) => void) {
  const child = spawn("node", ["scripts/catalog/new.ts", ...Object.entries({ ...ANSWERS, ...change }).flatMap(([key, value]) => [`--${key}`, value])], { cwd: shop, detached: true });
  let said = "";
  child.stdout.on("data", (text) => { said += text; });
  child.stderr.on("data", (text) => { said += text; });
  during?.(() => process.kill(-child.pid!, "SIGINT"));
  return new Promise<{ code: number | null; said: string }>((done) => child.on("close", (code) => done({ code, said })));
}

it.each([
  ["a file that is not a photo", { photo: "text.jpg" }, /text\.jpg is not a photo that can be read/],
  ["a folder", { photo: "catalog" }, /There is no file catalog/],
  ["a photo on a grey ground", { photo: "grey.jpg" }, /needs a plain white ground/],
  ["a name with no letter from a to z", { name: "椅子椅子" }, /Use letters from a to z/],
  ["a word that sells", { summary: "A perfect stool for your home." }, /"perfect" sells instead of tells/],
  ["a plain measure", { summary: "A stool, 25 cm high." }, /"25 cm" is a plain measure/],
])("says what is wrong with %s, and writes nothing", async (_, change, sentence) => {
  const before = files();
  const { code, said } = await run(change);
  expect([code, files()]).toEqual([1, before]);
  expect(said).toMatch(sentence);
}, 20_000);

it("leaves nothing behind when it is stopped in the middle", async () => {
  const [before, photos] = [files(), readFileSync(join(shop, "catalog/photos.json"), "utf8")];
  const { code } = await run({}, (stop) => {
    const wait = setInterval(() => { if (existsSync(join(shop, PRODUCT))) { clearInterval(wait); stop(); } }, 5);
  });
  expect(code).not.toBe(0);
  expect(files()).toEqual(before);
  expect(readFileSync(join(shop, "catalog/photos.json"), "utf8")).toBe(photos);
}, 20_000);

it("adds a product with its photo, and refuses the same name the second time", async () => {
  const first = await run();
  expect(first.said).toContain("Oak step stool is in the store.");
  const { item } = JSON.parse(readFileSync(join(shop, PRODUCT), "utf8")) as { item: number };
  expect(readdirSync(join(shop, "web/public/photos", String(item))).sort()).toEqual(["natural-oak-1-s.avif", "natural-oak-1-t.avif", "natural-oak-1.avif"]);
  const second = await run({ name: "Oak Step Stool" });
  expect([second.code, second.said.trim()]).toEqual([1, "--name: There is a product with this name."]);
}, 40_000);
