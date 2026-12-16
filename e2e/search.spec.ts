import { expect, test } from "./fixtures";

test.describe("trie search", () => {
  test("typing narrows the shelf and the X-ray shows the trie walk", async ({ page }) => {
    await page.goto("/");
    const grid = page.getByTestId("shelf-grid");
    await expect(grid.getByRole("article")).toHaveCount(200);
    await page.getByLabel("Search the catalogue").fill("ilia");
    await expect(grid.getByRole("heading", { name: /Iliad/ }).first()).toBeVisible();
    await expect(page.getByText(/^\d+ of 200 books$/)).not.toHaveText("200 of 200 books");
    const xray = page.getByRole("region", { name: "X-ray" }).or(page.locator("section[aria-labelledby=xray-title]"));
    await expect(xray.getByText("trie · search")).toBeVisible();
    await expect(xray.getByText(/^fewer than scan$/)).toBeVisible();
  });

  test("→ or End accepts the inline completion, and Tab leaves the box at once", async ({ page }) => {
    await page.goto("/");
    const box = page.getByLabel("Search the catalogue");
    await box.fill("odys");
    await expect(page.getByText(/Press → or End to complete “odyssey”/)).toBeVisible();
    await box.press("ArrowRight");
    await expect(box).toHaveValue("odyssey");
    await expect(box).toBeFocused();

    await box.fill("odys");
    await box.press("End");
    await expect(box).toHaveValue("odyssey");

    // Tab does not take the completion: one press moves focus on.
    await box.fill("odys");
    await expect(page.getByText(/Press → or End to complete/)).toBeVisible();
    await box.press("Tab");
    await expect(box).not.toBeFocused();
    await expect(box).toHaveValue("odys");
  });

  test("the query is kept in the URL and survives a reload", async ({ page }) => {
    await page.goto("/?q=saga");
    await expect(page.getByLabel("Search the catalogue")).toHaveValue("saga");
    await page.reload();
    await expect(page.getByTestId("shelf-grid").getByRole("article").first()).toBeVisible();
    await expect(page.getByText(/^\d+ of 200 books$/)).not.toHaveText("200 of 200 books");
  });

  test("no match shows a way back, and markup in the query stays text", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Search the catalogue").fill("<img src=x onerror=alert(1)>");
    await expect(page.getByText(/No book matches every word/)).toBeVisible();
    await expect(page.locator("main img")).toHaveCount(0);
    await page.getByRole("button", { name: "Clear the search" }).click();
    await expect(page.getByTestId("shelf-grid").getByRole("article")).toHaveCount(200);
  });

  test("on a phone the X-ray opens as a sheet", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/?q=edda");
    await page.getByRole("button", { name: /X-ray/ }).click();
    await expect(page.locator("section[aria-labelledby=xray-title]").getByText("trie · search")).toBeVisible();
  });
});
