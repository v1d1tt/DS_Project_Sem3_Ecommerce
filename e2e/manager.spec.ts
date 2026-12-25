import type { Page } from "@playwright/test";
import { MIRROR, addToCart, expect, managed as test, message, mounted, money, placeOrder, product, saved, visit } from "./shop";

const mirror = product(MIRROR);
const inQueue = (page: Page, number: string) => page.getByRole("navigation", { name: "Orders" }).getByRole("button", { name: number });
const step = (page: Page) => page.getByRole("main").locator("[aria-current=step]");

async function order(page: Page) {
  await addToCart(page, MIRROR);
  return placeOrder(page);
}
const searchProduct = (page: Page, name: string) => page.getByRole("searchbox", { name: "Find a product" }).fill(name);
async function findProduct(page: Page) {
  // The page first opens the best seller by itself. A choice made before that shows would be lost.
  await expect(page.getByRole("table", { name: "In stock" })).toBeVisible();
  await searchProduct(page, mirror.name);
  await page.getByRole("button", { name: new RegExp(mirror.name) }).click();
  // The fields still hold the best seller until the picked product is here.
  await expect(page.getByRole("region", { name: "Edit a product" }).getByRole("heading", { level: 3, name: mirror.name }).first()).toBeVisible();
}

test("I pack and send an order, and the shopper sees the new step", async ({ page }) => {
  const number = await order(page);
  await page.getByRole("link", { name: "Open the store manager" }).click();
  await expect(inQueue(page, number)).toContainText("yours");
  await inQueue(page, number).click();
  await page.getByRole("button", { name: "Pack it" }).click();
  await expect(message(page, `${number} is packed.`)).toBeVisible();
  await inQueue(page, number).click();
  await page.getByRole("button", { name: "Ship it" }).click();
  await expect(message(page, `${number} is on its way.`)).toBeVisible();

  await page.getByRole("link", { name: "Track an order" }).first().click();
  await page.getByRole("main").getByRole("listitem").filter({ hasText: number }).first().getByRole("link", { name: "Track order" }).click();
  await expect(step(page)).toContainText("On its way");
});

test("a message does not cover the menu of the manager", async ({ page }) => {
  await visit(page, "/manager");
  await page.getByRole("button", { name: "Pack it" }).click();
  await expect(message(page, "is packed.")).toBeVisible();
  const free = { trial: true, timeout: 1000 };
  await page.getByRole("navigation", { name: "Store manager" }).getByRole("link", { name: "Orders" }).click(free);
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click(free);
});

test("I change a price and take it back, and the product page shows both", async ({ page }) => {
  await visit(page, "/manager?view=stock");
  await findProduct(page);
  await page.getByLabel("Price in dollars").fill("70");
  await page.getByRole("button", { name: "Save price" }).click();
  const done = message(page, `${mirror.name} costs`);
  await expect(done).toContainText("$70");
  await page.getByRole("main").getByRole("article").getByRole("heading").getByRole("link", { name: mirror.name }).click();
  const price = page.getByRole("heading", { level: 1 }).locator("..");
  await expect(price.getByText("$70.00")).toBeVisible();
  await done.getByRole("button", { name: "Undo" }).click();
  await expect(price.getByText(money(mirror.price))).toBeVisible();
  await expect(price.getByText("$70.00")).toHaveCount(0);
});

async function sellOutGold(page: Page) {
  await visit(page, "/manager?view=stock");
  await findProduct(page);
  await page.getByRole("table", { name: "In stock" }).getByLabel("Gold").fill("0");
  await page.keyboard.press("Tab");
  const done = message(page, `${mirror.name}, Gold: 0 in stock.`);
  await expect(done).toBeVisible();
  await page.getByRole("main").getByRole("article").getByRole("heading").getByRole("link", { name: mirror.name }).click();
  await expect(page.getByRole("radio", { name: "Gold, sold out" })).toHaveCount(1);
  return done;
}

test("I change the stock and take it back, and the product page shows both", async ({ page }) => {
  const done = await sellOutGold(page);
  await page.getByTitle("Gold", { exact: true }).first().click();
  await expect(page.getByText("Sold out in gold")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sold out" })).toBeDisabled();
  await done.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("In stock", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to cart", exact: true }).first()).toBeEnabled();
});

test("a colour is no longer marked as sold out when its stock comes back", async ({ page }) => {
  const done = await sellOutGold(page);
  await done.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("radio", { name: "Gold, sold out" })).toHaveCount(0);
});

test("the product that I pick stays, also on a slow line", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => { release = done; });
  await page.route("**/data/p/*.json", async (route) => { await held; await route.continue(); });
  await visit(page, "/manager?view=stock");
  await searchProduct(page, mirror.name);
  await page.getByRole("button", { name: new RegExp(mirror.name) }).click();
  const picked = page.getByRole("region", { name: "Edit a product" }).getByRole("heading", { level: 3, name: mirror.name }).first();
  await expect(picked).toBeVisible();
  const late = page.waitForEvent("requestfinished", (request) => request.url().includes("/data/p/"));
  release();
  await late;
  // The engine answers in order, so the late product is on the page when this search has its answer.
  await searchProduct(page, "wall clock");
  await expect(page.getByRole("button", { name: /wall clock/i }).first()).toBeVisible();
  await expect(picked).toBeVisible();
});

test("I order more of what runs out first", async ({ page }) => {
  await visit(page, "/manager?view=stock");
  const row = page.getByRole("table").first().getByRole("row").nth(1);
  const more = row.getByRole("button", { name: /^Order \d+ more/ });
  const n = Number((await more.innerText()).match(/\d+/)![0]);
  const stock = row.getByRole("cell").nth(1);
  const before = Number(await stock.innerText());
  await more.click();
  await expect(stock).toHaveText(String(before + n));
});

test("the sales page counts my order", async ({ page }) => {
  await visit(page, "/manager?view=sales");
  const count = page.getByRole("term").filter({ hasText: /^Orders$/ }).locator("..").getByRole("definition");
  const before = Number((await count.innerText()).replace(/,/g, ""));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^\$[\d,]+ in the last 7 days$/);
  await expect(page.getByRole("region", { name: "Best sellers" }).getByRole("listitem").first()).toBeVisible();

  await order(page);
  await saved(page);
  await visit(page, "/manager?view=sales");
  await expect(count).toHaveText((before + 1).toLocaleString("en-US"));
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test("the three views fit the screen and I can pack an order", async ({ page }) => {
    for (const view of ["orders", "stock", "sales"]) {
      await page.goto(`/manager?view=${view}`);
      await mounted(page);
      await expect(page.getByRole("main").getByRole("button", { name: "Sign out" }), "the desk is there").toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), view).toBeLessThanOrEqual(375);
    }
    await visit(page, "/manager");
    const title = page.getByRole("heading", { level: 1, name: /Y-\d+/ });
    const number = (await title.innerText()).match(/Y-\d+/)![0];
    await page.getByRole("button", { name: "Pack it" }).click();
    await expect(message(page, `${number} is packed.`)).toBeVisible();
  });
});
