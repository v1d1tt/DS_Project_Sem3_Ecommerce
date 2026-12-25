import { pbkdf2Sync } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test as base, expect, type BrowserContext, type Locator, type Page } from "@playwright/test";

export { expect };

/** A request that the browser cancels because the shopper moved on is not a fault. */
const CANCELLED = /ERR_ABORTED|NS_BINDING_ABORTED|cancelled/;
/** In Safari the worker of a page that goes away reports its cancelled files as a fault. */
const ECHO = /Load failed .*\/worker-|didn't load completely/;

async function watch(context: BrowserContext, site: string, found: string[], allowed: RegExp[]) {
  const own = (url: string) => url.startsWith(site);
  await context.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => console.error(`Security policy: ${e.violatedDirective} ${e.blockedURI}`)));
  context.on("console", (m) => { if (m.type() === "error" || /content security policy/i.test(m.text())) found.push(`console: ${m.text()} ${m.location().url}`); });
  context.on("weberror", (e) => found.push(`thrown: ${e.error().message}`));
  context.on("requestfailed", (r) => { const why = r.failure()?.errorText ?? ""; if (CANCELLED.test(why)) { if (/\.wasm$|\/catalog-.*\.json$/.test(r.url())) allowed.push(ECHO); } else if (own(r.url())) found.push(`failed: ${r.url()} ${why}`); });
  context.on("response", (r) => { if (own(r.url()) && r.status() >= 400) found.push(`status ${r.status()}: ${r.url()}`); });
}

interface Trouble {
  /** Lets this test see the errors that match. */
  allow: (...patterns: RegExp[]) => void;
}
interface Used {
  /** Cookies, storage and database of a shop with a cart, saved items, a comparison, one order of a guest, and the store manager signed in. */
  state: Awaited<ReturnType<BrowserContext["storageState"]>>;
  order: string;
}

export const test = base.extend<{ trouble: Trouble }, { usedShop: Used }>({
  trouble: [
    async ({ context, baseURL }, use) => {
      const found: string[] = [];
      const allowed: RegExp[] = [];
      await watch(context, baseURL!, found, allowed);
      await use({ allow: (...patterns) => void allowed.push(...patterns) });
      expect(found.filter((line) => !allowed.some((a) => a.test(line))), "faults on the page").toEqual([]);
    },
    { auto: true },
  ],
  usedShop: [
    async ({ browser }, use, info) => {
      const context = await browser.newContext({ baseURL: info.project.use.baseURL });
      const page = await context.newPage();
      for (const id of [CHAIR, SOFA]) {
        await addToCart(page, id);
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await page.getByRole("button", { name: "Compare", exact: true }).click();
        await expect(page.getByRole("button", { name: "Comparing" })).toBeVisible();
        await saved(page);
      }
      const order = await placeOrder(page);
      await addToCart(page, MIRROR);
      await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), Object.values(MANAGER));
      const state = await context.storageState({ indexedDB: true });
      await context.close();
      await use({ state, order });
    },
    { scope: "worker" },
  ],
});

/** What the browser keeps while the store manager is signed in. */
const MANAGER = { name: "yardstick:manager", value: "true" };
/** A test that starts in a shop that was used before. */
export const used = test.extend({ storageState: async ({ usedShop }, use) => use(usedShop.state) });
/** A test that starts with the store manager signed in. */
export const managed = test.extend({ storageState: async ({ baseURL }, use) => use({ cookies: [], origins: [{ origin: baseURL!, localStorage: [MANAGER] }] }) });

export const CHAIR = "furniture/ambrose-spindle-armchair";
export const SOFA = "furniture/sorrel-tufted-sofa";
export const MIRROR = "decor/round-mirror-with-shelf";

export const store = JSON.parse(readFileSync("catalog/store.json", "utf8")) as {
  url: string;
  delivery: { options: { id: string; name: string; days: [number, number]; price: number; freeFrom: number | null }[] };
  returns: { days: number };
  promos: { code: string; value: number; from: number }[];
};
export const delivery = (id: string) => store.delivery.options.find((o) => o.id === id)!;
export const promo = (code: string) => store.promos.find((p) => p.code === code)!;

interface Size { w: number; d: number; h: number; kg?: number }
export interface Product {
  id: string;
  slug: string;
  department: string;
  category: string;
  name: string;
  maker: string;
  /** In cents, like every price here. */
  price: number;
  was?: number;
  size: Size;
  sizes?: (Size & { name: string; price: number })[];
  specs: Record<string, string>;
  colours: { name: string; stock: number | number[] }[];
}

const cents = (dollars: number) => Math.round(dollars * 100);

export function product(id: string): Product {
  const file = JSON.parse(readFileSync(`catalog/products/${id}.json`, "utf8")) as Product;
  const [department, slug] = id.split("/") as [string, string];
  return { ...file, id, slug, department, price: cents(file.price), was: file.was && cents(file.was), sizes: file.sizes?.map((s) => ({ ...s, price: cents(s.price) })) };
}

let all: Product[] | undefined;
export function productNamed(name: string): Product {
  all ??= readdirSync("catalog/products", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".json"))
    .map((file) => product(file.slice(0, -5).replaceAll("\\", "/")));
  const found = all.find((p) => p.name === name);
  if (!found) throw new Error(`No product has the name ${name}`);
  return found;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (amount: number) => usd.format(amount / 100);
export const measures = (s: Size) => `W ${s.w} × D ${s.d} × H ${s.h} cm`;

/** Opens an address and waits until the page answers to clicks. */
export async function visit(page: Page, path: string) {
  await page.goto(path);
  await mounted(page);
}
export async function mounted(page: Page) {
  await page.waitForFunction(() => "__vue_app__" in document.getElementById("app")!);
}
export async function reload(page: Page) {
  await page.reload();
  await mounted(page);
}

/**
 * Waits until the shop has saved its state. Each change holds one lock until it is saved, so call
 * this after the page shows the change and before a full page load.
 */
export async function saved(page: Page) {
  await page.evaluate(() => navigator.locks.request("yardstick:shop", () => undefined));
}

const slugOf = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export async function addToCart(page: Page, id: string, choice: { colour?: string; size?: string } = {}) {
  const thing = product(id);
  const query = new URLSearchParams();
  if (choice.colour) query.set("colour", slugOf(choice.colour));
  if (choice.size) query.set("size", slugOf(choice.size));
  await visit(page, `/p/${thing.slug}${query.size ? `?${query}` : ""}`);
  await page.getByRole("button", { name: "Add to cart", exact: true }).first().click();
  // The message comes after the cart is saved.
  await expect(message(page, `${thing.name} is in your cart.`).last()).toBeVisible();
}

/** Opens a page and waits until it is quiet. ':number' in the path is the number of an order. */
export async function ready(page: Page, path: string, order: string) {
  await page.goto(path.replace(":number", order));
  await mounted(page);
  await page.waitForLoadState("networkidle");
}

/** The short message at the bottom of the screen that holds these words. */
export const message = (page: Page, words: string) => page.getByRole("status").getByRole("paragraph").filter({ hasText: words });

/** One line of the sum next to a cart, a checkout or an order. */
export const sumLine = (page: Page, term: string | RegExp): Locator =>
  page.locator("dl > div").filter({ has: page.getByRole("term").filter({ hasText: term }) }).getByRole("definition");

export async function fillAddress(page: Page) {
  await page.getByLabel("Email").fill("kim.lee@example.com");
  await page.getByLabel("Full name").fill("Kim Lee");
  await page.getByLabel("Street and house number").fill("7 Plumb Line Road");
  await page.getByLabel("Postcode").fill("97205");
  await page.getByLabel("City").fill("Portland");
  await page.getByLabel("Country").selectOption({ label: "United States" });
}

export const MANAGER_LOGIN = { name: "boss", password: "true size 26" };
/** The real login of the store manager is in no file. This puts the code of the one above in its place. */
export async function ownManager(page: Page) {
  const [, salt, key] = /MANAGER = { salt: "(.+?)", key: "(.+?)" }/.exec(readFileSync("web/src/shop/account.ts", "utf8"))!;
  const own = pbkdf2Sync(`${MANAGER_LOGIN.name}\n${MANAGER_LOGIN.password}`, salt!, 600_000, 32, "sha256").toString("base64");
  await page.route("**/assets/*.js", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace(key!, own) });
  });
}

/** Fills in the sign-in form of a shopper or of the store manager, and sends it. */
export async function signIn(page: Page, name: string, password: string, button = "Sign in") {
  await page.getByLabel("User name").fill(name);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: button, exact: true }).click();
}

/** Orders what is in the cart, with the sample address. Gives the order number. */
export async function placeOrder(page: Page): Promise<string> {
  await visit(page, "/checkout");
  await page.getByRole("button", { name: "Use sample details" }).click();
  await page.getByRole("button", { name: "Place demo order" }).click();
  await page.waitForURL(/\/orders\/[^/]+$/);
  return decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);
}
