import { expect, expectNoSidewaysScroll, test } from "./fixtures";

test("the shelf lists the whole catalog from the engine", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/^200 of 200 books$/)).toBeVisible();
});

test("unknown pages show a way back", async ({ page }) => {
  await page.goto("/no/such/page");
  await expect(page.getByRole("heading", { name: "No card in this drawer" })).toBeVisible();
  await page.getByRole("link", { name: "Back to the shelf" }).click();
  await expect(page).toHaveURL("/");
});

for (const width of [320, 375, 768, 1280]) {
  test(`no sideways scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(page.getByTestId("shelf-grid")).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
}
