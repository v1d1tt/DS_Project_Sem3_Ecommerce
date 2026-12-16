import { expect, expectNoSidewaysScroll, test } from "./fixtures";

const KINDS = ["trie_prefix", "price_range", "lru", "undo", "order_queue", "bought_together", "top_k"];

test.describe("lab", () => {
  test("run all at 1,000: every row has the same answer and fewer steps", async ({ page }) => {
    await page.goto("/lab");
    await expect(page.getByRole("heading", { name: "The Lab" })).toBeVisible();
    // Idle: nothing has run, and each row says what Run does.
    await expect(page.getByText("not run yet")).toHaveCount(7);
    await expect(page.getByText(/^Run races the trie against a scan of every word/)).toBeVisible();

    await page.getByRole("button", { name: "Run all" }).click();
    await expect(page.getByText("same answer", { exact: true })).toHaveCount(7, { timeout: 20_000 });
    await expect(page.getByText("different!")).toHaveCount(0);

    await expect(page.getByRole("columnheader", { name: "Fewer steps" })).toBeVisible();
    const ratios = await page.getByTestId("fewer-steps").allTextContents();
    expect(ratios).toHaveLength(7);
    for (const s of ratios) expect(s).toMatch(/^\d[\d,.]*×$/);
    // Ours took fewer steps than naive on every row, so every ratio is above 1.
    for (const s of ratios) expect(Number(s.replace(/[×,]/g, ""))).toBeGreaterThan(1);

    await expect(page.getByRole("img", { name: /^Trie: .* log scale$/ })).toBeVisible();
    await expect(page.getByText("steps (log scale)").first()).toBeVisible();
    // The X-ray shows the last race.
    const xray = page.locator("section[aria-labelledby=xray-title]");
    await expect(xray.getByText(/top ten · race/)).toBeVisible();
    await expect(xray.getByText(/^fewer than full sort$/)).toBeVisible();

    // A reload starts from idle again.
    await page.reload();
    await expect(page.getByText("not run yet")).toHaveCount(7);
  });

  test("one row at 10,000, and the size survives a reload", async ({ page }) => {
    await page.goto("/lab");
    await page.getByRole("radio", { name: "10,000" }).check();
    await expect(page).toHaveURL(/size=10000/);
    await page.getByRole("button", { name: "Run LRU cache" }).click();
    const row = page.getByTestId("row-lru");
    await expect(row.getByText("same answer", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(row.getByTestId("fewer-steps")).toHaveText(/^\d[\d,.]*×$/);
    await expect(row.getByText(/2,000 operations on 10,000 made-up items/)).toBeVisible();
    // The other rows did not run.
    await expect(page.getByText("not run yet")).toHaveCount(6);

    await page.reload();
    await expect(page.getByRole("radio", { name: "10,000" })).toBeChecked();
  });

  test("a bad size in the URL falls back to 1,000", async ({ page }) => {
    await page.goto("/lab?size=999999999");
    await expect(page.getByRole("radio", { name: "1,000", exact: true })).toBeChecked();
    await page.goto("/lab?size=%3Cimg%20src%3Dx%3E");
    await expect(page.getByRole("radio", { name: "1,000", exact: true })).toBeChecked();
    await page.getByRole("button", { name: "Run Top ten" }).click();
    await expect(page.getByTestId("row-top_k").getByText("same answer", { exact: true })).toBeVisible({ timeout: 20_000 });
  });

  test("on a phone the page does not scroll sideways; the table scrolls in its own box", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/lab");
    await page.getByRole("button", { name: "Run all" }).click();
    await expect(page.getByText("same answer", { exact: true })).toHaveCount(KINDS.length, { timeout: 20_000 });
    await expectNoSidewaysScroll(page);
    const box = page.getByRole("region", { name: "Race results" });
    const wider = await box.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(wider).toBe(true);
  });
});

test.describe("lab worker", () => {
  test("races run in their own worker, which stops when the visitor leaves; the shelf still loads", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("shelf-grid").getByRole("article").first()).toBeVisible();
    expect(page.workers()).toHaveLength(1); // the shop worker

    await page.getByRole("link", { name: "Lab" }).click();
    await page.getByRole("radio", { name: "100,000" }).check();
    await page.getByRole("button", { name: "Run all" }).click();
    // A second worker, made for the Lab. In one shared worker, the shop would wait behind these races.
    await expect.poll(() => page.workers().length).toBe(2);

    // Leave while the races run: the Lab worker is stopped, and the shelf answers at once.
    await page.getByRole("link", { name: "Shelf" }).click();
    await expect.poll(() => page.workers().length).toBe(1);
    await expect(page.getByTestId("shelf-grid").getByRole("article").first()).toBeVisible({ timeout: 5_000 });
  });
});
