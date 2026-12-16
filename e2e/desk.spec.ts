import { expect, expectNoSidewaysScroll, test } from "./fixtures";
import type { Page } from "@playwright/test";

/** Put one book in the cart from the shelf and open the cart. */
async function addToCart(page: Page, title: RegExp) {
  await page.goto("/");
  const grid = page.getByTestId("shelf-grid");
  await grid.getByRole("article").first().waitFor();
  await grid.getByRole("heading", { name: title }).first().click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: "Added" })).toBeVisible();
  await page.getByRole("link", { name: /Cart/ }).click();
  await expect(page.getByTestId("cart-lines")).toBeVisible();
}

async function placeOrder(page: Page, title: RegExp, express: boolean) {
  await addToCart(page, title);
  await page.getByRole("radio", { name: express ? /Express/ : /Standard/ }).check();
  await page.getByRole("button", { name: "Place demo order" }).click();
  await expect(page.getByTestId("order-placed")).toBeVisible();
}

const waiting = (page: Page) => page.getByTestId("waiting").getByRole("listitem");
const served = (page: Page) => page.getByTestId("served").getByRole("listitem");
const xray = (page: Page) => page.locator("section[aria-labelledby=xray-title]");

test.describe("checkout and order desk", () => {
  test("express is served first, then oldest first, and put back restores the queue", async ({ page }) => {
    await placeOrder(page, /^The Odyssey$/, false);
    await expect(page.getByTestId("order-placed")).toContainText("#1");
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Cart$/ })).toBeVisible(); // no item badge
    await expect(page.getByRole("button", { name: /^Undo/ })).toBeDisabled();

    await placeOrder(page, /^The Iliad$/, true);
    await expect(page.getByTestId("order-placed")).toContainText("#2");
    await page.getByRole("link", { name: "See it on the desk" }).click();

    await expect(page).toHaveURL(/\/desk$/);
    await expect(waiting(page)).toHaveCount(2);
    // Order 2 was placed later, but it is express.
    await expect(waiting(page).nth(0)).toContainText("#2");
    await expect(waiting(page).nth(0)).toContainText("Express");
    await expect(waiting(page).nth(0)).toContainText("You");
    await expect(waiting(page).nth(1)).toContainText("#1");
    await expect(page.getByTestId("served-empty")).toBeVisible();

    await page.getByRole("button", { name: "Serve next", exact: true }).click();
    await expect(served(page)).toHaveCount(1);
    await expect(served(page).first()).toContainText("#2");
    await expect(waiting(page)).toHaveCount(1);
    await expect(xray(page).getByLabel("Heap as an array, slot order")).toBeVisible();
    await expect(xray(page).getByLabel("Served stack, newest first")).toContainText("#2");

    await page.getByRole("button", { name: "Serve next", exact: true }).click();
    await expect(served(page).first()).toContainText("#1");
    await expect(page.getByTestId("waiting-empty")).toBeVisible();
    await expect(page.getByRole("button", { name: "Serve next", exact: true })).toBeDisabled();

    await page.getByRole("button", { name: "Put back last served" }).click();
    await expect(waiting(page)).toHaveCount(1);
    await expect(waiting(page).first()).toContainText("#1");
    await page.getByRole("button", { name: "Put back last served" }).click();
    // Express order 2 returns with its original key and goes first again.
    await expect(waiting(page)).toHaveCount(2);
    await expect(waiting(page).first()).toContainText("#2");
    await expect(page.getByRole("button", { name: "Put back last served" })).toBeDisabled();
    await expect(page.getByTestId("served-empty")).toBeVisible();
  });

  test("simulated shoppers are labelled and the X-ray draws the heap", async ({ page }) => {
    await page.goto("/desk");
    await expect(page.getByTestId("waiting-empty")).toBeVisible();
    await expect(page.getByRole("link", { name: "Place one from your cart" })).toBeVisible();

    await page.getByRole("button", { name: "Add simulated shoppers" }).click();
    await expect(waiting(page)).toHaveCount(5); // the field starts at 5
    await expect(waiting(page).first()).toContainText("Simulated shopper");
    await expect(page.getByTestId("waiting")).toContainText("Simulated shopper 5");
    await expect(page.getByTestId("waiting")).not.toContainText("You");
    await expect(xray(page).getByText("heap · simulate")).toBeVisible();
    await expect(xray(page).getByLabel("Heap as an array, slot order").getByRole("listitem")).toHaveCount(5);
    await expect(xray(page).getByRole("img", { name: /^Heap of 5 orders/ })).toBeVisible();
    await expect(xray(page).getByRole("img", { name: /steps against \d+ for the naive version/ })).toBeVisible();

    await page.getByLabel("Simulated shoppers, 1 to 20").fill("20");
    await page.getByRole("button", { name: "Add simulated shoppers" }).click();
    await expect(waiting(page)).toHaveCount(25);
  });

  test("a reload keeps the queue, the served list and the order of service", async ({ page }) => {
    await placeOrder(page, /^The Odyssey$/, false);
    await page.getByRole("link", { name: "See it on the desk" }).click();
    await page.getByRole("button", { name: "Add simulated shoppers" }).click();
    await expect(waiting(page)).toHaveCount(6);
    await page.getByRole("button", { name: "Serve next", exact: true }).click();
    await page.getByRole("button", { name: "Serve next", exact: true }).click();
    await expect(served(page)).toHaveCount(2);
    const before = await waiting(page).allInnerTexts();
    const servedBefore = await served(page).allInnerTexts();

    await page.reload();
    await expect(waiting(page)).toHaveCount(4);
    expect(await waiting(page).allInnerTexts()).toEqual(before);
    expect(await served(page).allInnerTexts()).toEqual(servedBefore);
    await expect(xray(page).getByText(/Replayed \d+ events/)).toBeVisible();
  });

  test("a count outside 1 to 20 is refused with a message and adds nothing", async ({ page }) => {
    await page.goto("/desk");
    const field = page.getByLabel("Simulated shoppers, 1 to 20");
    const add = page.getByRole("button", { name: "Add simulated shoppers" });
    for (const bad of ["999", "-3", "0", "2.5", "abc", ""]) {
      await field.fill(bad);
      await add.click();
      await expect(page.getByText("Use a whole number from 1 to 20.")).toBeVisible();
      await expect(page.getByTestId("waiting-empty")).toBeVisible();
    }
    await field.fill("3");
    await add.click();
    await expect(waiting(page)).toHaveCount(3);
    await expect(page.getByText("Use a whole number from 1 to 20.")).toBeHidden();
  });

  test("a double click on Place demo order places one order and shows no error", async ({ page }) => {
    await addToCart(page, /^The Odyssey$/);
    // Two clicks in the same task: the second one lands before the first reply.
    await page.getByRole("button", { name: "Place demo order" }).evaluate((b) => {
      (b as HTMLButtonElement).click();
      (b as HTMLButtonElement).click();
    });
    await expect(page.getByTestId("order-placed")).toContainText("#1");
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.getByRole("link", { name: "See it on the desk" }).click();
    await expect(waiting(page)).toHaveCount(1);
  });

  test("the cart page checkout has no personal or payment fields", async ({ page }) => {
    await addToCart(page, /^The Odyssey$/);
    const form = page.getByRole("form", { name: "Place a demo order" });
    await expect(form.getByRole("radio")).toHaveCount(2);
    await expect(form.getByRole("textbox")).toHaveCount(0);
    await expect(form.getByText(/nothing is charged/i)).toBeVisible();
  });

  test("the cart and the desk fit a 375 px screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await placeOrder(page, /^The Odyssey$/, true);
    await expectNoSidewaysScroll(page);
    await page.getByRole("link", { name: "See it on the desk" }).click();
    await page.getByLabel("Simulated shoppers, 1 to 20").fill("20");
    await page.getByRole("button", { name: "Add simulated shoppers" }).click();
    await expect(waiting(page)).toHaveCount(21);
    await page.getByRole("button", { name: "Serve next", exact: true }).click();
    await expect(served(page)).toHaveCount(1);
    await expectNoSidewaysScroll(page);
    // The X-ray sheet opens and still fits.
    await page.getByRole("button", { name: /^X-ray/ }).click();
    await expect(page.getByRole("img", { name: /^Heap of 20 orders/ })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});
