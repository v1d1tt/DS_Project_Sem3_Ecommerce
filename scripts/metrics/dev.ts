// What a developer waits for: a fresh clone, a change in Rust, a new product and all checks.
// All changes happen in a clone in a temporary folder, which is removed at the end.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium, type Page } from "@playwright/test";
import sharp from "sharp";
import { readCatalog } from "../catalog/read.ts";
import { version } from "../engine/tools.ts";
import { freePort, row } from "./report.ts";

const seconds = (from: number) => (performance.now() - from) / 1000;
const took = (name: string, time: number, limit: number, target: string, before = "") => row(name, `${before}${time.toFixed(1)} s`, target, time < limit);

/** Seconds from a save of the Rust code until the reloaded page is drawn and uses the new engine. */
async function editEngine(page: Page, clone: string) {
  const file = join(clone, "engine/src/shop.rs");
  const original = readFileSync(file, "utf8");
  const change = async (words: string) => {
    await page.evaluate(() => { (window as { old?: boolean }).old = true; });
    const changed = original.replace("We do not know the code", words);
    if (changed === original) throw new Error(`The text to change is not in ${file}.`);
    const start = performance.now();
    writeFileSync(file, changed);
    await page.waitForFunction(() => !(window as { old?: boolean }).old && document.querySelector("main h1"), null, { timeout: 600_000 });
    return seconds(start);
  };
  await page.goto(new URL("/p/ambrose-spindle-armchair", page.url()).href, { waitUntil: "networkidle" });
  // A new dev server can show the wrong page at the first visit of a product. A reload is right.
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add to cart", exact: true }).first().click();
  await page.getByRole("banner").getByRole("link", { name: /^Cart/ }).click();
  await change("We do not know this code"); // not timed: the first build compiles all crates
  const time = await change("We do not know that code");
  await page.getByText("Add a promo code").click();
  await page.getByLabel("Code").fill("NOPE");
  await page.getByLabel("Code").press("Enter");
  await page.getByText("We do not know that code").waitFor();
  return time;
}

async function addProduct(clone: string, folder: string) {
  const photo = join(folder, "stool.png");
  const block = { create: { width: 500, height: 400, channels: 3, background: "#7c4727" } } as const;
  await sharp({ create: { width: 800, height: 800, channels: 3, background: "#ffffff" } }).composite([{ input: block }]).png().toFile(photo);
  const answers = {
    name: "Metric test stool", category: readCatalog().catalog.products[0]!.category, price: "39", size: "40x30x45", colour: "Brown", materials: "hardwood", photo,
    summary: "A stool that exists only while it is measured.",
    description: "This product is made by the measurement script to time the command that adds one. It is removed with the folder.",
  };
  const start = performance.now();
  execFileSync("node", ["--run", "new:product", "--", ...Object.entries(answers).flatMap(([key, value]) => [`--${key}`, value])], { cwd: clone, stdio: ["ignore", "ignore", "pipe"] });
  return seconds(start);
}

export async function dev() {
  const folder = mkdtempSync(join(tmpdir(), "metrics-clone-"));
  const clone = join(folder, "shop");
  const port = await freePort();
  const browser = await chromium.launch();
  let server: ReturnType<typeof spawn> | undefined;
  try {
    const page = await browser.newPage();
    const start = performance.now();
    execFileSync("git", ["clone", "--local", "--quiet", ".", clone]);
    let output = "";
    // detached: npm, Node and Vite get one process group, so that all of them can be stopped.
    server = spawn("npm", ["start", "--", "--port", String(port), "--strictPort"], { cwd: clone, detached: true, env: { ...process.env, CI: "1" } });
    for (const stream of [server.stdout!, server.stderr!]) stream.on("data", (text) => { output += text; });
    const url = `http://localhost:${port}/`;
    while (!(await fetch(url).then((r) => r.ok, () => false))) {
      if (server.exitCode !== null || seconds(start) > 180) throw new Error(`npm start did not answer.\n${output}`);
      await sleep(100);
    }
    await page.goto(url);
    await page.locator("main h1").waitFor({ timeout: 120_000 });
    took("Fresh clone to running shop", seconds(start), 10, "under 10 s, Node only");
    row("Commands after the clone", 1, "1");

    if (version("cargo") && version("wasm-bindgen")) took("Engine edit to result in the browser", await editEngine(page, clone), 4, "under 4 s, no reload by hand");
    else {
      console.error("The engine edit was not measured: it needs cargo and wasm-bindgen.");
      process.exitCode = 1;
    }
    took("Add a product", await addProduct(clone, folder), Infinity, "1 command, no Rust", "1 command, ");
  } finally {
    if (server?.pid && server.exitCode === null) process.kill(-server.pid);
    await browser.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }

  const start = performance.now();
  const check = spawnSync("node", ["--run", "check"], { encoding: "utf8" });
  if (check.status) console.error(check.stdout + check.stderr);
  const time = seconds(start);
  row("All local checks (`npm run check`)", `${time.toFixed(1)} s${check.status ? ", a check fails" : ""}`, "under 10 s", !check.status && time < 10);
}
