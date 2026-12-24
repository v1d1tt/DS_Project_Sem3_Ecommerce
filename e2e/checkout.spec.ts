import type { Page } from "@playwright/test";
import { CHAIR, MIRROR, addToCart, delivery, expect, fillAddress, message, money, placeOrder, product, test, used, visit } from "./shop";

const chair = product(CHAIR);
const mirror = product(MIRROR);
const carrier = product("pets/top-loading-pet-carrier");

const placeButton = (page: Page) => page.getByRole("button", { name: "Place demo order" });
const wrong = (page: Page) => page.locator("form [aria-invalid=true]");

async function toStep(page: Page, ...steps: string[]) {
  for (const step of steps) await page.getByRole("button", { name: step, exact: true }).click();
}
async function confirm(page: Page, ask: string, yes: string) {
  await page.getByRole("button", { name: ask }).click();
  await page.getByRole("dialog").getByRole("button", { name: yes }).click();
}

test("a missing or wrong field gets the focus and says what is wrong", async ({ page }) => {
  await addToCart(page, MIRROR);
  await visit(page, "/checkout");
  const email = page.getByLabel("Email");
  await placeButton(page).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription("Enter your email address.");

  await fillAddress(page);
  await email.fill("kim.lee@example");
  await placeButton(page).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription("Enter a complete email address, for example kim@example.com.");

  await email.fill("kim.lee@example.com");
  await page.getByLabel("Postcode").fill("");
  await placeButton(page).click();
  await expect(page.getByLabel("Postcode")).toBeFocused();
  await expect(page.getByLabel("Postcode")).toHaveAccessibleDescription("Enter your postcode.");
  await expect(page).toHaveURL("/checkout");
});

test("a wrong postcode gets the focus and says what is wrong", async ({ page }) => {
  await addToCart(page, MIRROR);
  await visit(page, "/checkout");
  await fillAddress(page);
  await page.getByLabel("Postcode").fill("!");
  await placeButton(page).click();
  await expect(page.getByLabel("Postcode")).toBeFocused();
  await expect(page.getByLabel("Postcode")).toHaveAttribute("aria-invalid", "true");
});

test("there is no field for a card", async ({ page }) => {
  await addToCart(page, MIRROR);
  await visit(page, "/checkout");
  await page.getByRole("button", { name: "Add flat, floor or company" }).click();
  await page.getByText("Add a note for the driver").click();
  await expect(page.getByLabel("Note for the driver")).toBeVisible();
  const fields = await page.locator("input, select, textarea").evaluateAll((all: HTMLInputElement[]) => all.map((f) => `${f.name} ${f.id} ${f.autocomplete} ${f.placeholder} ${f.labels?.[0]?.textContent ?? ""} ${f.ariaLabel ?? ""}`));
  expect(fields.length).toBeGreaterThan(8);
  expect(fields.filter((f) => /card|\bcc-|cvc|cvv|iban|expiry/i.test(f))).toEqual([]);
});

test("from a product to a placed order takes at most 4 screens and 8 fields", async ({ page }) => {
  const screens = new Set<string>();
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) screens.add(new URL(frame.url()).pathname.replace(/(\/orders)\/.+/, "$1")); });
  await addToCart(page, CHAIR);
  await message(page, `${chair.name} is in your cart.`).getByRole("link", { name: "Go to cart" }).click();
  await page.getByRole("link", { name: "Go to checkout" }).click();
  await placeButton(page).click();
  await expect(wrong(page).first()).toBeFocused();
  // Each empty field that must be filled is marked at once. The country comes from the browser.
  const needed = await wrong(page).count();
  expect(needed).toBeGreaterThanOrEqual(5);
  expect(needed).toBeLessThanOrEqual(8);
  await fillAddress(page);
  await expect(wrong(page)).toHaveCount(0);
  await placeButton(page).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thank you, Kim.");
  expect([...screens]).toEqual([`/p/${chair.slug}`, "/cart", "/checkout", "/orders"]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the message after 'Add to cart' leads to the cart and on to the checkout", async ({ page }) => {
    await addToCart(page, MIRROR);
    const added = message(page, `${mirror.name} is in your cart.`);
    await expect(added.getByRole("button", { name: "Undo" })).toBeInViewport({ ratio: 1 });
    await added.getByRole("link", { name: "Go to cart" }).tap();
    await expect(page).toHaveURL("/cart");
    await expect(added.getByRole("link", { name: "Go to cart" })).toHaveCount(0);
    await page.getByRole("link", { name: "Go to checkout" }).tap();
    await expect(page).toHaveURL("/checkout");
    const head = page.getByRole("banner");
    await expect(head.getByRole("link")).toHaveText(["Yardstick", "Back to cart", "Help"]);
    await expect(page.getByRole("searchbox")).toHaveCount(0);
    await head.getByRole("link", { name: "Back to cart" }).tap();
    await expect(page.getByRole("region", { name: "In your cart" }).getByRole("heading", { name: mirror.name })).toBeVisible();
  });
});

test("the confirmation gives the number and the delivery date, and the order can be tracked", async ({ page }) => {
  await page.clock.setFixedTime("2026-03-02T12:00:00Z");
  await addToCart(page, MIRROR);
  const number = await placeOrder(page);
  const arrives = "Arrives Thu, Mar 5 to Mon, Mar 9";
  await expect(page.getByText(`Order ${number} is placed.`)).toBeVisible();
  await expect(page.getByRole("heading", { name: arrives })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Order details" }).getByText(money(mirror.price + delivery("standard").price * 100))).toBeVisible();

  await page.getByRole("link", { name: "Track an order" }).first().click();
  const order = page.getByRole("main").getByRole("listitem").filter({ hasText: number }).first();
  await expect(order.getByRole("heading", { name: arrives })).toBeVisible();
  await order.getByRole("link", { name: "Track order" }).click();
  await expect(page).toHaveURL(`/orders/${number}`);
});

test("a cancelled order puts the units back in stock", async ({ page }) => {
  await addToCart(page, carrier.id);
  await placeOrder(page);
  const things = page.getByRole("region", { name: "In this order" });
  await things.getByRole("link", { name: carrier.name }).click();
  await expect(page.getByText("Sold out in blue and white")).toBeVisible();

  await page.goBack();
  await confirm(page, "Cancel order", "Cancel order");
  await expect(message(page, "The order is cancelled.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cancelled. Nothing was charged" })).toBeVisible();
  await things.getByRole("link", { name: carrier.name }).click();
  await expect(page.getByText("Only 1 left")).toBeVisible();
});

used("a delivered order can be sent back, and the return can be stopped", async ({ page, usedShop }) => {
  await visit(page, `/orders/${usedShop.order}`);
  await toStep(page, "Pack it", "Ship it", "Load the van", "Mark as delivered");
  await expect(page.getByRole("heading", { name: /^Delivered on / })).toBeVisible();
  await confirm(page, "Return items", "Start the return");
  await expect(page.getByRole("heading", { name: /^Return started/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Return items" })).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel the return" }).click();
  await expect(message(page, "The return is stopped. You keep the order.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Return items" })).toBeVisible();
});

used("I buy the same again and see the cart, because something else is in it", async ({ page }) => {
  await visit(page, "/orders");
  await page.getByRole("button", { name: "Buy again" }).click();
  await expect(page).toHaveURL("/cart");
  const cart = page.getByRole("region", { name: "In your cart" });
  await expect(cart.getByRole("heading", { name: chair.name })).toBeVisible();
  await expect(cart.getByRole("link", { name: "Sorrel tufted sofa" })).toBeVisible();
});

test("with an empty cart, 'Buy again' and one more click place the same order", async ({ page }) => {
  await addToCart(page, MIRROR);
  const first = await placeOrder(page);
  await page.getByRole("link", { name: "Track an order" }).first().click();
  await page.getByRole("button", { name: "Buy again" }).click();
  await expect(page).toHaveURL("/checkout");
  const order = page.getByRole("complementary", { name: "Your order" });
  await expect(order.getByRole("listitem")).toContainText([mirror.name]);
  await expect(order.getByText(money(mirror.price + delivery("standard").price * 100))).toBeVisible();
  await placeButton(page).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thank you, Sam.");
  await expect(page).not.toHaveURL(`/orders/${first}`);
});
