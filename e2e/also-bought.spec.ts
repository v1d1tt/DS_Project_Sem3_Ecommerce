import { expect, expectNoSidewaysScroll, test } from "./fixtures";
import type { Page } from "@playwright/test";

const xray = (page: Page) => page.locator("section[aria-labelledby=xray-title]");
const strip = (page: Page) => page.getByTestId("bestsellers");

async function waitForShelf(page: Page) {
  await page.getByTestId("shelf-grid").getByRole("article").first().waitFor();
}

/** Add simulated shoppers at the desk: two rounds of 20, so a few books share orders. */
async function addShoppers(page: Page) {
  await page.goto("/desk");
  await page.getByLabel("Simulated shoppers, 1 to 20").fill("20");
  for (const total of [20, 40]) {
    await page.getByRole("button", { name: "Add simulated shoppers" }).click();
    await expect(page.getByTestId("waiting").getByRole("listitem")).toHaveCount(total);
  }
}

/** Open the bestsellers one by one until a book page lists books bought with it. */
async function openBookWithNeighbours(page: Page): Promise<string> {
  const hrefs = await strip(page).getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
  for (const href of hrefs) {
    await page.goto(href);
    const list = page.getByTestId("also-list");
    await expect(list.or(page.getByTestId("also-empty"))).toBeVisible();
    if (await list.isVisible()) return href;
  }
  throw new Error("no bestseller was bought with another book");
}

test.describe("readers also bought and bestsellers", () => {
  test("a new visitor sees no bestsellers and an empty also-bought with a way forward", async ({ page }) => {
    await page.goto("/");
    await waitForShelf(page);
    await expect(page.getByRole("heading", { name: "Two hundred old stories, indexed by hand" })).toBeVisible();
    await expect(strip(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Bestsellers" })).toHaveCount(0);

    await page.getByTestId("shelf-grid").getByRole("heading", { name: /^The Odyssey$/ }).first().click();
    await expect(page.getByRole("heading", { name: "Readers also bought" })).toBeVisible();
    await expect(page.getByTestId("also-empty")).toContainText("Nobody has bought this with another book yet.");
    await page.getByRole("link", { name: "Add simulated shoppers at the desk" }).click();
    await expect(page).toHaveURL(/\/desk$/);
  });

  test("simulated shoppers fill the strip and the also-bought list, and a reload keeps both", async ({ page }) => {
    await addShoppers(page);
    await page.getByRole("link", { name: "Shelf" }).click();
    await waitForShelf(page);
    await expect(strip(page)).toBeVisible();
    await expect(strip(page).getByRole("listitem")).toHaveCount(5);
    await expect(strip(page).getByRole("listitem").first()).toContainText(/\d+ copies? sold/);
    // The strip sits below the browse bar and above the results.
    const boxes = await Promise.all([page.getByTestId("browse-summary").boundingBox(), strip(page).boundingBox(), page.getByTestId("shelf-grid").boundingBox()]);
    expect(boxes[0]!.y).toBeLessThan(boxes[1]!.y);
    expect(boxes[1]!.y).toBeLessThan(boxes[2]!.y);
    // The bestsellers run is in the X-ray (no search is running).
    await expect(xray(page).getByText("topk · bestsellers")).toBeVisible();

    // Reload: the strip is rebuilt from the saved log.
    const titles = await strip(page).getByRole("listitem").allInnerTexts();
    await page.reload();
    await expect(strip(page).getByRole("listitem")).toHaveCount(5);
    expect(await strip(page).getByRole("listitem").allInnerTexts()).toEqual(titles);

    // A bestseller links to its book page.
    const href = await openBookWithNeighbours(page);
    await expect(page).toHaveURL(href);
    const cards = page.getByTestId("also-list").getByRole("listitem");
    expect(await cards.count()).toBeGreaterThanOrEqual(1);
    expect(await cards.count()).toBeLessThanOrEqual(4);
    await expect(cards.first()).toContainText(/bought together \d+ times?/);
    await expect(xray(page).getByText("graph · also bought")).toBeVisible();
    await expect(xray(page).getByRole("img", { name: /is joined to \d+ books?/ })).toBeVisible();

    const before = await cards.allInnerTexts();
    await page.reload();
    await expect(cards.first()).toBeVisible();
    expect(await cards.allInnerTexts()).toEqual(before);

    // A neighbour is a link to another book page.
    await cards.first().getByRole("link").click();
    await expect(page).not.toHaveURL(href);
    await expect(page.getByRole("heading", { name: "Readers also bought" })).toBeVisible();
  });

  test("a search keeps the X-ray when the bestsellers load", async ({ page }) => {
    await addShoppers(page);
    await page.goto("/?q=sagas");
    await waitForShelf(page);
    await expect(strip(page)).toBeVisible();
    await expect(xray(page).getByText("trie · search")).toBeVisible();
    await expect(xray(page).getByText("topk · bestsellers")).toHaveCount(0);
  });

  test("a hostile book address shows the not-found page", async ({ page }) => {
    for (const bad of ["%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E", "..%2F..%2Fdesk", "999999999999", "-1", "%00"]) {
      await page.goto(`/book/${bad}`);
      await expect(page.getByTestId("book-not-found")).toBeVisible();
      await expect(page.getByRole("heading", { name: "Readers also bought" })).toHaveCount(0);
    }
  });

  test("the shelf and a book page fit a 375 px screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await addShoppers(page);
    await page.goto("/");
    await waitForShelf(page);
    await expect(strip(page)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await openBookWithNeighbours(page);
    await expect(page.getByTestId("also-list")).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.getByRole("button", { name: /^X-ray/ }).click();
    await expect(page.getByRole("img", { name: /is joined to \d+ books?/ })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});
