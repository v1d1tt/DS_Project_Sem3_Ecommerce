import type { Page } from "@playwright/test";
import { CHAIR, MIRROR, SOFA, expect, message, mounted, product, reload, saved, test, visit } from "./shop";

const chair = product(CHAIR);
const sofa = product(SOFA);
const mirror = product(MIRROR);

const card = (page: Page, name: string) => page.getByRole("main").getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });
/** The first list of the saved page holds the saved things, not the ones looked at. */
const kept = (page: Page, name: string) => page.getByRole("main").getByRole("list").first().getByRole("heading", { name, exact: true });
const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true });

async function saveFromProductPage(page: Page, slug: string) {
  await visit(page, `/p/${slug}`);
  await save(page).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");
  await saved(page);
}

test("I save a thing, find it on the saved page, remove it and take that back", async ({ page }) => {
  await saveFromProductPage(page, chair.slug);
  await page.getByRole("link", { name: /^Saved/ }).click();
  await expect(kept(page, chair.name)).toBeVisible();

  await page.getByRole("button", { name: `Save ${chair.name}` }).first().click();
  await expect(page.getByRole("heading", { name: "Nothing saved yet" })).toBeVisible();
  await message(page, `${chair.name} was removed from your saved items.`).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("1 item, saved in this browser.")).toBeVisible();
  await expect(kept(page, chair.name)).toBeVisible();
});

test("the choice of photos or scale is the same on every list", async ({ page }) => {
  await saveFromProductPage(page, chair.slug);
  await page.getByRole("link", { name: /^Saved/ }).click();
  await page.getByRole("button", { name: "To scale" }).click();
  await visit(page, "/d/lighting");
  await expect(page.getByRole("button", { name: "To scale" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Photos" }).click();
  await visit(page, "/saved");
  await expect(page.getByRole("button", { name: "Photos" })).toHaveAttribute("aria-pressed", "true");
});

test("I compare four things and can hide the rows that are the same", async ({ page }) => {
  // Cheap parcels all come the same way, so at least the delivery row is the same.
  await visit(page, "/d/kitchen?price=-7000");
  const cards = page.getByRole("region", { name: "Products" }).getByRole("article");
  const names = await cards.getByRole("heading").allInnerTexts();
  const bar = page.getByRole("region", { name: "Products to compare" });
  for (const [n, name] of names.slice(0, 4).entries()) {
    await card(page, name).getByRole("button", { name: `Compare ${name}` }).click();
    await expect(bar).toContainText(n ? `${n + 1} products to compare` : "Pick one more to compare");
  }
  await card(page, names[4]!).getByRole("button", { name: `Compare ${names[4]}` }).click();
  await expect(message(page, "You can compare up to 4 products. Remove one first.")).toBeVisible();
  await expect(bar.getByRole("button", { name: /^Remove .* from the comparison$/ })).toHaveCount(4);

  await bar.getByRole("link", { name: "Compare" }).click();
  await expect(page).toHaveURL("/compare");
  const table = page.getByRole("region", { name: "Comparison" }).getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveCount(5);
  // The facts of each product arrive one by one. All have a material, so this row is full at the end.
  await expect(table.getByRole("row", { name: /^Material/ })).not.toContainText("Not listed");
  /** True for each shown row whose cells are all the same. */
  const same = () => table.locator("tbody").getByRole("row").evaluateAll((rows) => rows.map((row) => new Set([...row.querySelectorAll("td")].map((cell) => cell.textContent)).size === 1));
  const rows = table.locator("tbody").getByRole("row");
  await expect.poll(same).toContain(true);
  const before = await rows.count();

  await page.getByRole("checkbox", { name: "Show only differences" }).check();
  await expect.poll(same).not.toContain(true);
  expect(await rows.count()).toBeLessThan(before);
  await page.getByRole("button", { name: `Remove ${names[0]}` }).click();
  await expect(table.getByRole("columnheader")).toHaveCount(4);
});

test("saved things and the comparison are still there after a reload", async ({ page }) => {
  await saveFromProductPage(page, chair.slug);
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByRole("button", { name: "Comparing" })).toBeVisible();
  await saved(page);
  await reload(page);
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Comparing" })).toBeVisible();
  await visit(page, "/saved");
  await expect(kept(page, chair.name)).toBeVisible();
});

test("a second tab shows the change at once", async ({ page, context }) => {
  await saveFromProductPage(page, chair.slug);
  const second = await context.newPage();
  await second.goto("/saved");
  await mounted(second);
  await expect(kept(second, chair.name)).toBeVisible();

  await saveFromProductPage(page, sofa.slug);
  await expect(kept(second, sofa.name)).toBeVisible();

  await saveFromProductPage(page, mirror.slug);
  await page.getByRole("button", { name: "Add to cart", exact: true }).first().click();
  await expect(kept(second, mirror.name)).toBeVisible();
  await expect(second.getByRole("link", { name: "Cart 1" })).toBeVisible();
});

test("what I delete in one tab does not come back from another tab", async ({ page, context }) => {
  await saveFromProductPage(page, chair.slug);
  const second = await context.newPage();
  await second.goto("/saved");
  await mounted(second);
  await expect(kept(second, chair.name)).toBeVisible();

  await visit(page, "/account");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
  await expect(second.getByRole("heading", { name: "Nothing saved yet" })).toBeVisible();

  await saveFromProductPage(second, sofa.slug);
  await visit(page, "/saved");
  await expect(kept(page, sofa.name)).toBeVisible();
  await expect(kept(page, chair.name)).toHaveCount(0);
});
