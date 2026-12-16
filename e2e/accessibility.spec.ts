import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";

/** Put a book in the cart from its page. */
async function add(page: Page, id: string) {
  await page.goto(`/book/${id}`);
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: "Added" })).toBeVisible();
}

test.describe("titles and focus", () => {
  test("each page names itself in the tab title", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle("Trie & True: a bookshop that shows its data structures");
    await page.goto("/book/odyssey-butler");
    await expect(page).toHaveTitle("The Odyssey · Trie & True");
    await page.goto("/book/no-such-book");
    await expect(page).toHaveTitle("Book not found · Trie & True");
    await page.goto("/cart");
    await expect(page).toHaveTitle("Cart · Trie & True");
    await page.goto("/desk");
    await expect(page).toHaveTitle("Order desk · Trie & True");
    await page.goto("/lab");
    await expect(page).toHaveTitle("The Lab · Trie & True");
    await page.goto("/no/such/page");
    await expect(page).toHaveTitle("Page not found · Trie & True");
  });

  test("moving from one book to another inside the app updates the title", async ({ page }) => {
    await page.goto("/");
    const grid = page.getByTestId("shelf-grid");
    await grid.getByRole("heading", { name: /^The Iliad$/ }).first().click();
    await expect(page).toHaveTitle("The Iliad · Trie & True");
    await page.getByRole("link", { name: "Cart" }).click();
    await expect(page).toHaveTitle("Cart · Trie & True");
  });

  test("after Remove, focus moves to the next line's Remove, then to the heading", async ({ page }) => {
    await add(page, "iliad-butler");
    await add(page, "odyssey-butler");
    await page.goto("/cart");
    await expect(page.getByTestId("cart-lines").getByRole("listitem")).toHaveCount(2);

    const first = page.getByTestId("cart-lines").getByRole("button", { name: /^Remove / }).first();
    const firstName = await first.getAttribute("aria-label");
    await first.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("cart-lines").getByRole("listitem")).toHaveCount(1);
    const next = page.getByTestId("cart-lines").getByRole("button", { name: /^Remove / });
    expect(await next.getAttribute("aria-label")).not.toBe(firstName);
    await expect(next).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Your cart" })).toBeFocused();
  });

  test("the line total is read with its name, and the shortcut hint fits the platform", async ({ page }) => {
    await add(page, "odyssey-butler");
    await page.goto("/cart");
    await expect(page.getByTestId("cart-lines").getByText(/^Line total \$\d+\.\d\d$/)).toBeVisible();
    // The test browser is not an Apple one, so the hint names Ctrl.
    await expect(page.getByTestId("undo-keys")).toHaveText("Ctrl+Z undoes, Ctrl+Shift+Z redoes");
  });
});

test.describe("on an Apple platform", () => {
  test.use({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" });

  test("the undo hint shows ⌘Z, and both Cmd and Ctrl undo", async ({ page }) => {
    await add(page, "odyssey-butler");
    await page.goto("/cart");
    await expect(page.getByTestId("undo-keys")).toHaveText("⌘Z undoes, Shift+⌘Z redoes");
    await page.getByRole("button", { name: "Remove The Odyssey" }).click();
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await page.keyboard.press("Meta+z");
    await expect(page.getByTestId("cart-lines")).toBeVisible();
    await page.keyboard.press("Control+Shift+z");
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
  });
});
