import { expect, expectNoSidewaysScroll, test } from "./fixtures";

const dollars = (text: string) => Number(text.replace(/[^0-9.]/g, ""));
const xray = (page: import("@playwright/test").Page) => page.locator("section[aria-labelledby=xray-title]");

async function prices(page: import("@playwright/test").Page) {
  const texts = await page.getByTestId("shelf-grid").locator("article .price").allTextContents();
  return texts.map(dollars);
}

test.describe("price tree", () => {
  test("sorting by price puts the cheapest book first, and the other way round", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("shelf-grid").getByRole("article")).toHaveCount(200);
    await page.getByLabel("Sort").selectOption("price_asc");
    await expect(page).toHaveURL(/sort=price_asc/);
    await expect.poll(async () => (await prices(page))[0]).toBe(6.99);
    const asc = await prices(page);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    await expect(xray(page).getByText("avl · range")).toBeVisible();
    await expect(xray(page).getByText("Sorted 200 books by price")).toBeVisible();

    await page.getByLabel("Sort").selectOption("price_desc");
    await expect.poll(async () => (await prices(page))[0]).toBe(Math.max(...asc));
    const desc = await prices(page);
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
  });

  test("the price range narrows the shelf and says where it sits in the shop", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("shelf-grid").getByRole("article")).toHaveCount(200);
    await page.locator("#min").fill("15");
    await page.locator("#max").fill("25");
    const summary = page.getByTestId("browse-summary");
    await expect(summary).toContainText("$15–$25");
    await expect(summary).toContainText(/\d+ books, the \d+(st|nd|rd|th) to \d+(st|nd|rd|th) cheapest in the shop/);
    await expect.poll(async () => (await prices(page)).length).toBeLessThan(200);
    for (const p of await prices(page)) expect(p).toBeGreaterThanOrEqual(15);
    for (const p of await prices(page)) expect(p).toBeLessThan(26);
    // Moving the lowest price above the highest pushes the highest along.
    await page.locator("#min").fill("40");
    await expect(page.locator("#max")).toHaveValue("40");

    await page.getByRole("button", { name: "Reset sort and prices" }).click();
    await expect(page.getByTestId("shelf-grid").getByRole("article")).toHaveCount(200);
    await expect(page).not.toHaveURL(/min=|max=|sort=/);
  });

  test("sort and range live in the URL and survive a reload", async ({ page }) => {
    await page.goto("/?q=saga&sort=price_desc&min=15&max=25");
    await expect(page.getByLabel("Sort")).toHaveValue("price_desc");
    await expect(page.locator("#min")).toHaveValue("15");
    await expect(page.locator("#max")).toHaveValue("25");
    await expect(page.getByTestId("shelf-grid").getByRole("article").first()).toBeVisible();
    const before = await prices(page);
    expect(before.length).toBeGreaterThan(0);
    expect(before).toEqual([...before].sort((a, b) => b - a));
    for (const p of before) expect(p).toBeGreaterThanOrEqual(15);

    await page.reload();
    await expect(page.getByLabel("Sort")).toHaveValue("price_desc");
    await expect(page.locator("#min")).toHaveValue("15");
    await expect(page.getByTestId("shelf-grid").getByRole("article").first()).toBeVisible();
    expect(await prices(page)).toEqual(before);
    await expect(page).toHaveURL(/q=saga/);
  });

  test("a hostile URL falls back to the defaults and is cleaned", async ({ page }) => {
    await page.goto("/?min=-5&max=abc&sort=evil");
    await expect(page.getByTestId("shelf-grid").getByRole("article")).toHaveCount(200);
    await expect(page.getByLabel("Sort")).toHaveValue("relevance");
    await expect(page.locator("#min")).toHaveValue("6");
    await expect(page).not.toHaveURL(/evil|abc|min=|max=/);

    await page.goto("/?min=900&max=3&sort=price_asc");
    await expect(page.getByTestId("shelf-grid").getByRole("article").first()).toBeVisible();
    await expect(page.getByLabel("Sort")).toHaveValue("price_asc");
  });

  test("a range with no books offers a way back", async ({ page }) => {
    await page.goto("/?q=edda&min=50&max=50");
    await expect(page.getByText(/in this price range/)).toBeVisible();
    await page.getByRole("button", { name: "Reset sort and prices" }).last().click();
    await expect(page.getByTestId("shelf-grid").getByRole("article").first()).toBeVisible();
  });

  test("the X-ray draws the price tree on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/?sort=price_asc&min=10&max=20");
    await expect(page.getByTestId("shelf-grid").getByRole("article").first()).toBeVisible();
    await page.getByRole("button", { name: /X-ray/ }).click();
    const panel = xray(page);
    await expect(panel.getByText("avl · range")).toBeVisible();
    const svg = panel.locator("figure svg");
    await expect(svg).toBeVisible();
    expect(await svg.locator("g.node").count()).toBeGreaterThan(5);
    expect(await svg.locator("g.node.found").count()).toBeGreaterThan(0);
    await expect(panel.getByText(/O\(log n \+ k\)/)).toBeVisible();
    const box = await panel.locator("figure .scroll").boundingBox();
    expect(box!.width).toBeLessThanOrEqual(375);
    await expectNoSidewaysScroll(page);
  });
});
