import { readFileSync } from "node:fs";
import type { Page, Route } from "@playwright/test";
import { CHAIR, SOFA, expect, measures, product, productNamed, reload, test, visit } from "./shop";

const chair = product(CHAIR);
const sofa = product(SOFA);

const list = (page: Page) => page.getByRole("region", { name: "Products" });
const filters = (page: Page) => page.getByRole("complementary", { name: "Filters" });
const facet = (page: Page, value: string) => filters(page).getByRole("checkbox", { name: new RegExp(`^${value} \\d+$`) });
const chip = (page: Page, text: string) => page.getByRole("list", { name: "Active filters" }).getByRole("button", { name: `Remove ${text}`, exact: true });
const total = (page: Page) => list(page).getByText(/^[\d,]+ products?$/).first();
const count = async (page: Page) => Number((await total(page).innerText()).split(" ")[0]);
const names = (page: Page) => list(page).getByRole("article").getByRole("heading").allInnerTexts();
const lowest = (name: string) => { const p = productNamed(name); return p.sizes ? Math.min(...p.sizes.map((s) => s.price)) : p.price; };

async function search(page: Page, words: string) {
  await visit(page, "/");
  await page.getByRole("combobox", { name: "Search products" }).fill(words);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(total(page)).toBeVisible();
}

test("suggestions come while I type and I can choose one with the keyboard", async ({ page }) => {
  await visit(page, "/");
  const box = page.getByRole("combobox", { name: "Search products" });
  await box.pressSequentially("ambrose");
  const option = page.getByRole("option", { name: new RegExp(chair.name) });
  await expect(option).toBeVisible();
  await expect(async () => {
    await box.press("ArrowDown");
    await expect(option).toHaveAttribute("aria-selected", "true", { timeout: 200 });
  }).toPass();
  await box.press("Enter");
  await expect(page).toHaveURL(`/p/${chair.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(chair.name);
});

test("on a low window the suggestions start with the kinds of products, and none is cut", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await visit(page, "/");
  await page.getByRole("combobox", { name: "Search products" }).fill("sofa");
  const options = page.getByRole("listbox", { name: "Suggestions" }).getByRole("option");
  await expect(options.first()).toContainText("Sofas");
  await expect(options.last()).toBeInViewport({ ratio: 1 });
});

test("a typing mistake is read as the right word", async ({ page }) => {
  await search(page, "armchiar");
  await expect(list(page).getByText("Showing results for armchair instead of armchiar.")).toBeVisible();
  await expect(list(page).getByRole("heading", { name: chair.name })).toBeVisible();
});

test("another word for the same thing finds it", async ({ page }) => {
  await search(page, "couch");
  await expect(list(page).getByRole("heading", { name: sofa.name })).toBeVisible();
});

test("a price limit in the search text holds", async ({ page }) => {
  await search(page, "lamp under $60");
  await expect(chip(page, "Up to $60")).toBeVisible();
  const found = await names(page);
  expect(found.length).toBeGreaterThan(1);
  for (const name of found) expect(lowest(name), name).toBeLessThanOrEqual(6000);
});

test("colour and width limits in the search text hold", async ({ page }) => {
  await search(page, "red sofa max 2 m wide");
  await expect(chip(page, "Red")).toBeVisible();
  await expect(chip(page, "Up to 200 cm wide")).toBeVisible();
  const found = await names(page);
  expect(found.length).toBeGreaterThan(0);
  for (const name of found) expect(productNamed(name).size.w, name).toBeLessThanOrEqual(200);
});

test("filters show counts, take two values at once and come off one by one or all together", async ({ page }) => {
  await visit(page, "/d/furniture");
  const all = await count(page);
  const blue = Number((await facet(page, "Blue").locator("..").innerText()).match(/\d+$/)![0]);
  const grey = Number((await facet(page, "Grey").locator("..").innerText()).match(/\d+$/)![0]);

  await facet(page, "Blue").check();
  await expect(total(page)).toHaveText(`${blue} products`);
  await facet(page, "Grey").check();
  await expect(page).toHaveURL(/colour=blue(,|%2C)grey/);
  await expect(chip(page, "Grey")).toBeVisible();
  const both = await count(page);
  expect(both).toBeGreaterThan(Math.max(blue, grey));
  expect(both).toBeLessThanOrEqual(blue + grey);
  await expect(facet(page, "Grey")).toHaveAccessibleName(`Grey ${grey}`);

  await filters(page).getByRole("button", { name: /^On sale \d+$/ }).click();
  await expect(chip(page, "On sale")).toBeVisible();
  await chip(page, "Blue").click();
  await expect(chip(page, "Blue")).toBeHidden();
  await expect(facet(page, "Blue")).not.toBeChecked();
  await expect(facet(page, "Grey")).toBeChecked();
  await chip(page, "On sale").click();
  await expect(total(page)).toHaveText(`${grey} products`);

  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(total(page)).toHaveText(`${all} products`);
  await expect(page).toHaveURL("/d/furniture");
});

test("a price range keeps only what lies in it", async ({ page }) => {
  await visit(page, "/d/furniture");
  const price = filters(page).locator("details").filter({ has: page.locator("summary", { hasText: "Price" }) });
  await price.getByRole("textbox", { name: "To $" }).fill("100");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/price=-10000/);
  await expect(chip(page, "Up to $100")).toBeVisible();
  await expect.poll(async () => (await names(page)).every((name) => lowest(name) <= 10_000)).toBe(true);
});

test("sorting by price puts the cheapest first", async ({ page }) => {
  await visit(page, "/d/lighting");
  await page.getByRole("combobox", { name: "Sort by" }).selectOption("Price, low to high");
  await expect(page).toHaveURL(/sort=price-up/);
  await expect.poll(async () => { const prices = (await names(page)).map(lowest); return String(prices) === String([...prices].sort((a, b) => a - b)); }).toBe(true);
});

test("the next page shows other products", async ({ page }) => {
  await visit(page, "/d/furniture");
  const first = await names(page);
  await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
  await expect.poll(async () => (await names(page)).filter((name) => first.includes(name))).toEqual([]);
});

test("the address holds the whole list, through a reload and the back button", async ({ page }) => {
  await visit(page, "/d/furniture");
  await facet(page, "Brown").check();
  await expect(chip(page, "Brown")).toBeVisible();
  await page.getByRole("combobox", { name: "Sort by" }).selectOption("Price, high to low");
  await expect(page).toHaveURL(/colour=brown.*sort=price-down/);
  const shown = await names(page);

  await reload(page);
  await expect(facet(page, "Brown")).toBeChecked();
  await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("price-down");
  await expect.poll(() => names(page)).toEqual(shown);

  await page.goBack();
  await expect(page).toHaveURL(/\/d\/furniture\?colour=brown$/);
  await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("best");
  await page.goBack();
  await expect(page).toHaveURL("/d/furniture");
  await expect(facet(page, "Brown")).not.toBeChecked();
});

test("the view to scale draws every product at one scale", async ({ page }) => {
  await visit(page, "/d/furniture");
  await page.getByRole("button", { name: "To scale" }).click();
  await expect(page).toHaveURL(/view=scale/);
  const pictures = list(page).locator("a img");
  await expect(pictures.first()).toBeVisible();
  const drawn = await pictures.evaluateAll((all) => all.map((img) => ({ src: img.getAttribute("src")!.replace(/(-s)?\.avif$/, ""), width: Number(img.getAttribute("width")), slug: img.closest("a")!.pathname.split("/").pop()! })));
  const scales = drawn.map(({ src, width, slug }) => {
    const detail = JSON.parse(readFileSync(`dist/data/p/${slug}.json`, "utf8")) as { colours: { photos: { src: string; mm: number }[] }[] };
    return width / detail.colours.flatMap((c) => c.photos).find((p) => p.src === src)!.mm;
  });
  expect(scales.length).toBeGreaterThan(10);
  expect(Math.max(...scales) / Math.min(...scales)).toBeLessThan(1.01);

  // The next list opens the same way, also after a new start of the browser.
  await visit(page, "/d/lighting");
  await expect(page.getByRole("button", { name: "To scale" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Photos", exact: true }).click();
  await expect(list(page).getByRole("article").first()).toBeVisible();
});

test("an empty result says which limit is in the way and offers a way out", async ({ page }) => {
  await search(page, "lamp under $1");
  await expect(total(page)).toHaveText("0 products");
  await expect(list(page).getByRole("heading", { name: "No exact matches" })).toBeVisible();
  await list(page).getByRole("button", { name: /^Without .under \$1. \d+ products$/ }).click();
  await expect(page).toHaveURL(/q=lamp$/);
  await expect.poll(() => count(page)).toBeGreaterThan(0);
});

test("the store menu and the breadcrumbs lead around the store", async ({ page }) => {
  await visit(page, "/");
  await page.getByRole("button", { name: "Shop", exact: true }).click();
  await page.getByRole("button", { name: "Lighting" }).click();
  await page.getByRole("region", { name: "Lighting" }).getByRole("link", { name: "Table lamps" }).click();
  await expect(page).toHaveURL("/d/lighting/table-lamps");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Table lamps");
  await expect(page.getByRole("button", { name: "Shop", exact: true })).toHaveAttribute("aria-expanded", "false");

  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await crumbs.getByRole("link", { name: "Lighting" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lighting");
  await crumbs.getByRole("link", { name: "Home" }).click();
  await expect(page).toHaveURL("/");
});

test("the unit switch changes sizes everywhere and is kept", async ({ page }) => {
  await visit(page, "/d/furniture/armchairs");
  const card = list(page).getByRole("article").filter({ has: page.getByRole("heading", { name: chair.name }) });
  await expect(card.getByText(measures(chair.size))).toBeVisible();

  await page.getByRole("button", { name: /^Units:/ }).click();
  const inches = "W 26½ × D 31½ × H 33½ in";
  await expect(card.getByText(inches)).toBeVisible();
  await card.getByRole("link", { name: chair.name }).click();
  await expect(page.getByRole("main").getByText(inches).first()).toBeVisible();

  await reload(page);
  await expect(page.getByRole("main").getByText(inches).first()).toBeVisible();
  await page.getByRole("button", { name: /^Units:/ }).click();
  await expect(page.getByRole("main").getByText(measures(chair.size)).first()).toBeVisible();
});

test("a colour from my search words can be switched off among the filters", async ({ page }) => {
  await visit(page, "/search?q=red%20sofa");
  const red = page.getByRole("complementary", { name: "Filters" }).getByRole("checkbox", { name: /^Red \d/ });
  await expect(red).toBeChecked();
  await red.click();
  await expect(red).not.toBeChecked();
  await expect(page).toHaveURL("/search?q=sofa");
});

test("a page that cannot load says so and loads on the next try", async ({ page, trouble }) => {
  // Each browser has its own words for the same fault.
  trouble.allow(/\.wasm/, /Failed to load resource/, /Failed to fetch|Load failed|JSHandle@object/, /didn't load/);
  await page.route("**/*.wasm", (route) => route.abort());
  await page.goto("/search?q=lamp");
  await expect(page.getByRole("heading", { level: 1, name: "This page didn't load" })).toBeVisible();
  await page.unroute("**/*.wasm");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("region", { name: "Products" }).getByRole("article").first()).toBeVisible();
});

for (const path of ["/orders", "/search?q=lamp"]) {
  test(`${path} does not say that it failed when I go on while it loads`, async ({ page }) => {
    // Safari stops the loads of the old page at once, and the old page stays until the next one answers.
    const late = (ms: number) => async (route: Route) => { await new Promise((next) => setTimeout(next, ms)); await route.continue().catch(() => undefined); };
    await page.route("**/*.wasm", late(3000));
    await page.route("**/help", late(1000));
    await page.addInitScript(() => new MutationObserver(() => {
      if (document.querySelector("h1")?.textContent?.includes("didn't load")) sessionStorage.setItem("failed", location.pathname);
    }).observe(document, { childList: true, subtree: true, characterData: true }));
    await page.goto(path);
    await page.evaluate(() => { location.href = "/help"; });
    await expect(page.getByRole("heading", { level: 1, name: "Help" })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("failed"))).toBeNull();
  });
}
