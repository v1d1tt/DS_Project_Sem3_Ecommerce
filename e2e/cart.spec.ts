import type { Page } from "@playwright/test";
import { MIRROR, SOFA, addToCart, delivery, expect, message, money, product, promo, reload, saved, sumLine, test, used } from "./shop";

const mirror = product(MIRROR);
const sofa = product(SOFA);
const carrier = product("pets/top-loading-pet-carrier");
const standard = delivery("standard");
const express = delivery("express");

const cart = (page: Page) => page.getByRole("region", { name: "In your cart" });
const later = (page: Page) => page.getByRole("region", { name: "Saved for later" });
const line = (page: Page, name: string) => cart(page).getByRole("listitem").filter({ has: page.getByRole("heading", { name }) });
const howMany = (page: Page, name: string) => page.getByRole("textbox", { name: `Quantity of ${name}` });
const oneMore = (page: Page, name: string) => page.getByRole("group", { name: `Quantity of ${name}` }).getByRole("button", { name: "One more" });
const total = (page: Page) => sumLine(page, /^Total$/);
/** Moves inside the site, so no save has to finish first. */
const openCart = (page: Page) => page.getByRole("link", { name: /^Cart/ }).click();

async function useCode(page: Page, code: string) {
  await page.getByText("Add a promo code").click();
  await page.getByRole("textbox", { name: "Code" }).fill(code);
  await page.getByRole("button", { name: "Apply" }).click();
}

test("on a wide window a message stands under the cart, or at the lower edge when the cart is out of view", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await addToCart(page, MIRROR);
  const top = async () => (await message(page, "is in your cart.").last().boundingBox())!.y;
  const under = (await page.getByRole("banner").boundingBox())!.height;
  await expect.poll(top).toBeGreaterThanOrEqual(under);
  await expect.poll(top).toBeLessThan(under + 40);

  await page.getByRole("button", { name: "Close message" }).click();
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.getByRole("button", { name: "Add to cart", exact: true }).first().click();
  await expect.poll(top).toBeGreaterThan(768 - 120);
});

test("I change the number, remove a thing, then undo and redo", async ({ page }) => {
  await addToCart(page, MIRROR);
  await addToCart(page, carrier.id);
  await openCart(page);
  await expect(total(page)).toHaveText(money(mirror.price + carrier.price));

  await oneMore(page, mirror.name).click();
  await expect(howMany(page, mirror.name)).toHaveValue("2");
  await expect(total(page)).toHaveText(money(2 * mirror.price + carrier.price));

  await page.getByRole("button", { name: `Remove ${carrier.name}` }).click();
  await expect(line(page, carrier.name)).toHaveCount(0);
  await cart(page).getByRole("button", { name: "Undo" }).press("Enter");
  await expect(line(page, carrier.name)).toBeVisible();
  await cart(page).getByRole("button", { name: "Undo" }).click();
  await expect(howMany(page, mirror.name)).toHaveValue("1");
  await cart(page).getByRole("button", { name: "Redo" }).click();
  await expect(howMany(page, mirror.name)).toHaveValue("2");
  await cart(page).getByRole("button", { name: "Redo" }).press("Enter");
  await expect(line(page, carrier.name)).toHaveCount(0);
  await expect(total(page)).toHaveText(money(2 * mirror.price));
});

test("I save a thing for later and move it back", async ({ page }) => {
  await addToCart(page, MIRROR);
  await openCart(page);
  await line(page, mirror.name).getByRole("button", { name: "Save for later" }).click();
  await expect(later(page).getByRole("heading", { name: mirror.name })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your cart is empty" })).toBeVisible();

  await later(page).getByRole("button", { name: "Move to cart" }).click();
  await expect(cart(page).getByRole("heading", { name: mirror.name })).toBeVisible();
  await expect(later(page)).toHaveCount(0);
});

test("a good code takes money off and can be removed", async ({ page }) => {
  await addToCart(page, MIRROR);
  await openCart(page);
  await useCode(page, "firstinch");
  const off = Math.round((mirror.price * promo("FIRSTINCH").value) / 100);
  await expect(sumLine(page, "Code FIRSTINCH")).toHaveText(`−${money(off)}`);
  await expect(total(page)).toHaveText(money(mirror.price - off + standard.price * 100));

  await page.getByRole("complementary", { name: "Sum" }).getByRole("button", { name: "Remove", exact: true }).click();
  await expect(sumLine(page, "Code FIRSTINCH")).toHaveCount(0);
  await expect(total(page)).toHaveText(money(mirror.price + standard.price * 100));
});

test("a wrong code is named, and a code below its limit says how much is missing", async ({ page }) => {
  await addToCart(page, MIRROR);
  await openCart(page);
  await useCode(page, "NOPE");
  await expect(page.getByRole("alert")).toHaveText("The code NOPE doesn't exist.");

  await page.getByRole("textbox", { name: "Code" }).fill("BIGFIT");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText(`Spend ${money(promo("BIGFIT").from * 100 - mirror.price)} more to use BIGFIT.`)).toBeVisible();
  await expect(sumLine(page, "Code BIGFIT")).toHaveCount(0);
});

test("the free delivery code makes standard delivery free", async ({ page }) => {
  await addToCart(page, carrier.id);
  await openCart(page);
  await expect(total(page)).toHaveText(money(carrier.price + standard.price * 100));
  await useCode(page, "POSTFREE");
  await expect(sumLine(page, standard.name)).toHaveText("Free");
  await expect(total(page)).toHaveText(money(carrier.price));
});

used("the first order code does not work for a second order", async ({ page }) => {
  await page.goto("/cart");
  await useCode(page, "FIRSTINCH");
  await expect(page.getByText("FIRSTINCH works on a first order only.")).toBeVisible();
});

test("I choose a delivery and reach free delivery", async ({ page }) => {
  await addToCart(page, carrier.id);
  await openCart(page);
  const free = standard.freeFrom! * 100;
  await expect(page.getByText(`Add ${money(free - carrier.price)} more for free delivery.`)).toBeVisible();
  await page.getByRole("radio", { name: new RegExp(`^${express.name}`) }).check();
  await expect(sumLine(page, express.name)).toHaveText(money(express.price * 100));
  await expect(total(page)).toHaveText(money(carrier.price + express.price * 100));

  await page.getByRole("radio", { name: new RegExp(`^${standard.name}`) }).check();
  await expect(total(page)).toHaveText(money(carrier.price + standard.price * 100));
  await addToCart(page, MIRROR);
  await openCart(page);
  await expect(page.getByText("You get free delivery.", { exact: true }).first()).toBeVisible();
  await expect(sumLine(page, standard.name)).toHaveText("Free");
  await expect(total(page)).toHaveText(money(carrier.price + mirror.price));
});

test("the sum is right to the cent and is the same after a reload", async ({ page }) => {
  await addToCart(page, MIRROR);
  await addToCart(page, SOFA);
  await openCart(page);
  await howMany(page, mirror.name).fill("3");
  await page.keyboard.press("Enter");
  await useCode(page, "FIRSTINCH");

  const subtotal = sofa.price + 3 * mirror.price;
  const off = Math.round((subtotal * promo("FIRSTINCH").value) / 100);
  const large = delivery("two-person");
  // The code takes the sum under the limit more for free delivery. Delivery stays free: a code never makes a cart dearer.
  expect(subtotal).toBeGreaterThan(large.freeFrom! * 100);
  expect(subtotal - off).toBeLessThan(large.freeFrom! * 100);
  const check = async () => {
    await expect(sumLine(page, /^Items$/)).toHaveText(money(sofa.was! + 3 * mirror.price));
    await expect(sumLine(page, "Discounts")).toHaveText(`−${money(sofa.was! - sofa.price)}`);
    await expect(sumLine(page, "Code FIRSTINCH")).toHaveText(`−${money(off)}`);
    await expect(sumLine(page, large.name)).toHaveText("Free");
    await expect(total(page)).toHaveText(money(subtotal - off));
  };
  await check();
  await saved(page);
  await reload(page);
  await check();
  await expect(howMany(page, mirror.name)).toHaveValue("3");
});

test("the button to go on is on the first screen of a low window", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await addToCart(page, MIRROR);
  await addToCart(page, SOFA);
  await openCart(page);
  await expect(page.getByRole("link", { name: "Go to checkout" })).toBeInViewport({ ratio: 1 });
  // Large things have one way of delivery, so there is nothing to choose.
  await expect(page.getByText("so two people will carry it")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
});

test("an empty cart offers a way on", async ({ page }) => {
  await addToCart(page, MIRROR);
  await openCart(page);
  await page.getByRole("button", { name: "Empty cart" }).click();
  await expect(page.getByRole("heading", { name: "Your cart is empty" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Check my space" })).toBeVisible();
  await page.getByRole("link", { name: "Browse all products" }).click();
  await expect(page).toHaveURL("/search");
});

test("I cannot put more in the cart than there is in stock", async ({ page }) => {
  await addToCart(page, carrier.id);
  await addToCart(page, carrier.id);
  await expect(message(page, `Only 1 left of ${carrier.name}.`)).toBeVisible();
  await openCart(page);
  await expect(howMany(page, carrier.name)).toHaveValue("1");
  await expect(oneMore(page, carrier.name)).toBeDisabled();
  await howMany(page, carrier.name).fill("5");
  await page.keyboard.press("Enter");
  await expect(howMany(page, carrier.name)).toHaveValue("1");
  await expect(total(page)).toHaveText(money(carrier.price + standard.price * 100));
});
