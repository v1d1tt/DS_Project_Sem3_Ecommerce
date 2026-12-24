import type { Locator, Page } from "@playwright/test";
import { SOFA, expect, message, money, product, productNamed, sumLine, test, visit, type Product } from "./shop";

/** A thing goes in as it stands or turned by a quarter. Sides are in cm, an open side is not there. */
function goesIn(thing: Product, space: { w: number; d?: number; h?: number }) {
  const { w, d = Infinity, h = Infinity } = space;
  return (thing.sizes ?? [thing.size]).some((s) => s.h <= h && ((s.w <= w && s.d <= d) || (s.d <= w && s.w <= d)));
}
const offered = (page: Page) => page.getByRole("main").getByRole("article").getByRole("heading").allInnerTexts();
const heading = (page: Page) => page.getByRole("heading", { level: 2, name: /go(es)? in/ });

async function width(page: Page, cm: number) {
  await page.getByRole("textbox", { name: "Width cm" }).fill(String(cm));
  await page.keyboard.press("Enter");
}

test("from the home page to all that fits a 90 cm gap takes 3 clicks or fewer", async ({ page }) => {
  await visit(page, "/");
  let clicks = 0;
  const click = async (target: Locator) => { clicks++; await target.click(); };

  await click(page.getByRole("banner").getByRole("link", { name: "Will it fit?" }));
  // The home page has fields with the same names, so the fit page must be there first.
  await expect(page.getByRole("heading", { level: 1, name: "Will it fit?" })).toBeVisible();
  await click(page.getByRole("textbox", { name: "Width cm" }));
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("90");
  await page.keyboard.press("Tab");
  await expect(page).toHaveURL("/fit?fits=900x500x1900");
  // Only the width counts here, so the other two sides are left open.
  for (const open of ["/fit?fits=900xx1900", "/fit?fits=900xx"]) {
    await page.keyboard.press("Delete");
    await page.keyboard.press("Tab");
    await expect(page).toHaveURL(open);
  }
  const count = (await heading(page).innerText()).split(" ")[0]!;
  await click(page.getByRole("link", { name: "See all with filters" }));
  await expect(page.getByRole("region", { name: "Products" }).getByText(`${count} products`)).toBeVisible();

  expect(clicks).toBeLessThanOrEqual(3);
  const names = await offered(page);
  expect(names.length).toBe(24);
  for (const name of names) expect(goesIn(productNamed(name), { w: 90 }), name).toBe(true);
});

// FAULT: on the home page a typed or kept size throws "could not be cloned", so the count stays the old one.
test.fixme("the home page counts what fits while I type the size", async ({ page }) => {
  await visit(page, "/");
  const see = page.getByRole("button", { name: /^See \d+ products that fit$/ });
  const before = await see.innerText();
  await page.getByRole("textbox", { name: "Width cm" }).fill("30");
  await page.keyboard.press("Tab");
  await expect(see).not.toHaveText(before);
});

test("a thing that is too large is not offered", async ({ page }) => {
  await visit(page, "/fit");
  await width(page, 90);
  await expect(page).toHaveURL(/fits=900x500x1900/);
  await expect(heading(page)).toBeVisible();
  const names = await offered(page);
  expect(names.length).toBeGreaterThan(10);
  for (const name of names) expect(goesIn(productNamed(name), { w: 90, d: 50, h: 190 }), name).toBe(true);
  await expect(page.getByRole("list", { name: "Kinds that go in" }).getByRole("button", { name: /^Sofas/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: product(SOFA).name })).toHaveCount(0);
});

test("I plan two things in a free space and put both in the cart", async ({ page }) => {
  await visit(page, "/fit");
  await width(page, 150);
  await expect(page).toHaveURL(/fits=1500x/);
  const plan = page.getByRole("region", { name: "Your plan" });
  const chosen: Product[] = [];
  let left = 150;
  for (let n = 0; n < 2; n++) {
    // A thing with sizes needs its own page first, so the plan takes things with one size.
    const usable = async () => (await page.getByRole("button", { name: /^Put it in: / }).evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")!.slice("Put it in: ".length))))
      .map(productNamed).filter((p) => !p.sizes && p.size.w <= left && p.size.w < 80);
    await expect.poll(async () => (await usable()).length).toBeGreaterThan(0);
    const [thing] = await usable();
    chosen.push(thing!);
    left = Math.round((left - thing!.size.w) * 10) / 10;
    await page.getByRole("button", { name: `Put it in: ${thing!.name}` }).click();
    await expect(plan.getByRole("listitem")).toHaveCount(n + 1);
    await expect(plan).toContainText(`${left} cm of the width is left.`);
  }
  const sum = chosen[0]!.price + chosen[1]!.price;
  await expect(plan).toContainText(`${money(sum)} so far.`);

  await plan.getByRole("button", { name: "Add all 2 to cart" }).click();
  await message(page, "2 things from your plan in the cart.").getByRole("button", { name: "Go to cart" }).click();
  await expect(page).toHaveURL("/cart");
  for (const thing of chosen) await expect(page.getByRole("region", { name: "In your cart" }).getByRole("link", { name: thing.name, exact: true })).toBeVisible();
  await expect(sumLine(page, /^Products$/)).toHaveText(money(chosen.reduce((all, p) => all + (p.was ?? p.price), 0)));
});
