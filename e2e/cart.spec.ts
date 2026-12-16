import { expect, expectNoSidewaysScroll, test } from "./fixtures";
import type { Page } from "@playwright/test";

const dollars = (text: string | null) => Math.round(Number((text ?? "").replace(/[^0-9.]/g, "")) * 100);
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Open a book from the shelf by clicking its card, and return its demo price in cents. */
async function openFromShelf(page: Page, title: RegExp) {
  await page.goto("/");
  const grid = page.getByTestId("shelf-grid");
  await grid.getByRole("article").first().waitFor();
  await grid.getByRole("heading", { name: title }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  return dollars(await page.locator(".price .num").first().textContent());
}

test.describe("book page and cart", () => {
  test("add two copies, change, remove, undo and redo", async ({ page }) => {
    const price = await openFromShelf(page, /^The Odyssey$/);
    await page.getByRole("button", { name: "One more, quantity" }).click();
    await expect(page.getByLabel("Quantity", { exact: true })).toHaveValue("2");
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("button", { name: "Added" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Cart, 2 items/ })).toBeVisible();

    await page.getByRole("link", { name: /Cart/ }).click();
    await expect(page.getByTestId("subtotal")).toHaveText(money(2 * price));

    await page.getByRole("button", { name: "One more, quantity of The Odyssey" }).click();
    await expect(page.getByTestId("subtotal")).toHaveText(money(3 * price));
    await expect(page.getByRole("link", { name: /Cart, 3 items/ })).toBeVisible();

    await page.getByRole("button", { name: "Remove The Odyssey" }).click();
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Browse the shelf" })).toBeVisible();

    await page.getByRole("button", { name: "Undo Remove The Odyssey" }).click();
    await expect(page.getByTestId("subtotal")).toHaveText(money(3 * price));

    await page.getByRole("button", { name: "Redo Remove The Odyssey" }).click();
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Redo/ })).toBeDisabled();

    // The X-ray shows the two stacks after a redo.
    const xray = page.locator("section[aria-labelledby=xray-title]");
    await expect(xray.getByText("undo stack · redo")).toBeVisible();
    await expect(xray.getByLabel("undone stack, top first")).toBeVisible();
  });

  test("a reload keeps the cart and recently viewed, and the X-ray shows the replay", async ({ page }) => {
    await openFromShelf(page, /^The Odyssey$/);
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("button", { name: "Added" })).toBeVisible();
    await page.goto("/");
    await page.getByTestId("shelf-grid").getByRole("article").first().waitFor();
    await expect(page.locator("section[aria-labelledby=recent-title]")).toBeVisible();

    await page.reload();
    await expect(page.locator("section[aria-labelledby=recent-title]").getByRole("link", { name: "The Odyssey" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Cart, 1 item/ })).toBeVisible();
    await expect(page.locator("section[aria-labelledby=xray-title]").getByText(/Replayed \d+ events/)).toBeVisible();

    await page.getByRole("link", { name: /Cart/ }).click();
    await expect(page.getByTestId("cart-lines").getByRole("link", { name: "The Odyssey" })).toBeVisible();
    // The undo history is rebuilt by the replay too.
    await expect(page.getByRole("button", { name: "Undo Add The Odyssey" })).toBeEnabled();
  });

  test("recently viewed keeps the six newest books, newest first", async ({ page }) => {
    await page.goto("/");
    const grid = page.getByTestId("shelf-grid");
    await grid.getByRole("article").first().waitFor();
    const slugs = await grid.getByRole("link").evaluateAll((a) => a.slice(0, 8).map((x) => x.getAttribute("href")!));
    for (const [i, href] of slugs.entries()) {
      await page.goto(href);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Each visit is saved to IndexedDB after the page shows; wait for it before the next full page load.
      await waitForSavedEvents(page, i + 1);
    }
    await page.goto("/");
    const strip = page.locator("section[aria-labelledby=recent-title] a");
    await expect(strip).toHaveCount(6);
    await expect(strip.first()).toHaveAttribute("href", slugs[7]!);
    await expect(strip.last()).toHaveAttribute("href", slugs[2]!);
  });

  test("Cmd or Ctrl + Z undoes and Shift + Z redoes on the cart page", async ({ page }) => {
    await openFromShelf(page, /^The Iliad$/);
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("button", { name: "Added" })).toBeVisible();
    await page.getByRole("link", { name: /Cart/ }).click();
    await expect(page.getByTestId("cart-lines")).toBeVisible();

    await page.getByRole("button", { name: "Remove The Iliad" }).click();
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.getByTestId("cart-lines")).toBeVisible();
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
  });

  test("a book card is one link: reachable by keyboard and by clicking the cover", async ({ page }) => {
    await page.goto("/");
    const grid = page.getByTestId("shelf-grid");
    await grid.getByRole("article").first().waitFor();
    const link = grid.getByRole("article").first().getByRole("link");
    const href = await link.getAttribute("href");
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${href}$`));

    await page.goBack();
    await grid.getByRole("article").nth(1).click({ position: { x: 30, y: 40 } }); // on the cover
    await expect(page).toHaveURL(/\/book\/./);
  });

  test("an unknown book address shows a not-found state with a way back", async ({ page }) => {
    await page.goto("/book/no-such-book");
    await expect(page.getByTestId("book-not-found")).toBeVisible();
    await page.getByTestId("book-not-found").getByRole("link", { name: "Back to the shelf" }).click();
    await expect(page.getByTestId("shelf-grid").getByRole("article")).toHaveCount(200);
  });

  test("the quantity field pulls 0 and 1000 back into 1 to 99", async ({ page }) => {
    await openFromShelf(page, /^The Odyssey$/);
    const qty = page.getByLabel("Quantity", { exact: true });
    await qty.fill("0");
    await expect(page.getByText("Use a number from 1 to 99.")).toBeVisible();
    await qty.blur();
    await expect(qty).toHaveValue("1");
    await qty.fill("1000");
    await expect(page.getByText("Use a number from 1 to 99.")).toBeVisible();
    await qty.blur();
    await expect(qty).toHaveValue("99");
    await qty.fill("abc");
    await qty.blur();
    await expect(qty).toHaveValue("99");
    await expect(page.getByRole("button", { name: "One more, quantity" })).toBeDisabled();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("link", { name: /Cart, 99 items/ })).toBeVisible();
  });

  test("an empty cart offers a way to the shelf", async ({ page }) => {
    await page.goto("/cart");
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await page.getByRole("link", { name: "Browse the shelf" }).click();
    await expect(page.getByTestId("shelf-grid").getByRole("article")).toHaveCount(200);
  });

  test("the book page and the cart fit a 375 px screen", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await openFromShelf(page, /^The Odyssey$/);
    await expectNoSidewaysScroll(page);
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("button", { name: "Added" })).toBeVisible();
    await page.getByRole("link", { name: /Cart/ }).click();
    await expect(page.getByTestId("cart-lines")).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});

/** Resolves when the saved event log in IndexedDB holds at least `n` events. */
async function waitForSavedEvents(page: import("@playwright/test").Page, n: number) {
  await page.waitForFunction(
    (want) =>
      new Promise<boolean>((resolve) => {
        const open = indexedDB.open("keyval-store");
        open.onerror = () => resolve(false);
        open.onsuccess = () => {
          const get = open.result.transaction("keyval", "readonly").objectStore("keyval").get("trie-true:events:v1");
          get.onerror = () => resolve(false);
          get.onsuccess = () => {
            const saved = get.result as { events?: unknown[] } | undefined;
            resolve((saved?.events?.length ?? 0) >= want);
          };
        };
      }),
    n,
  );
}
