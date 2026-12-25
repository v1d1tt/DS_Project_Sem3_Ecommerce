// The demo sign-in: an account of this browser, and the store manager.
import type { Page } from "@playwright/test";
import { MANAGER_LOGIN, MIRROR, addToCart, expect, message, ownManager, placeOrder, product, saved, signIn, test, visit } from "./shop";

const mirror = product(MIRROR);
const PASSWORD = "true size 24";
const header = (page: Page) => page.getByRole("banner").getByRole("navigation", { name: "Your things" });

async function signUp(page: Page, name: string) {
  await page.getByRole("radio", { name: "I am new here" }).check();
  await signIn(page, name, PASSWORD, "Create account");
  await expect(message(page, `You are signed in as ${name}.`)).toBeVisible();
}
async function signOut(page: Page) {
  await visit(page, "/account");
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await expect(message(page, "You are signed out.")).toBeVisible();
}

test("I make an account on the way, and only I see its orders", async ({ page }) => {
  await addToCart(page, MIRROR);
  await header(page).getByRole("link", { name: "Sign in" }).click();
  await signUp(page, "Sam");
  await expect(page, "back to where I was").toHaveURL(new RegExp(`/p/${mirror.slug}$`));
  await expect(header(page).getByRole("link", { name: "Account of Sam" })).toBeVisible();
  const number = await placeOrder(page);
  await saved(page);

  await signOut(page);
  await visit(page, "/orders");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No orders yet");
  await expect(page.getByText("The orders of an account show when you sign in.")).toBeVisible();
  await visit(page, `/orders/${number}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to see this order");
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("radio", { name: "I have an account" })).toBeChecked();
  await signIn(page, "Sam", "true size 25");
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAccessibleDescription("This is not the password of this account.");
  await signIn(page, "Sam", PASSWORD);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Order ${number}`);

  await signOut(page);
  await visit(page, "/sign-in");
  await signUp(page, "Kim");
  await visit(page, "/orders");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No orders yet");
});

test("what I ordered as a guest moves into my new account", async ({ page }) => {
  await addToCart(page, MIRROR);
  const number = await placeOrder(page);
  await saved(page);
  await visit(page, "/sign-in");
  await signUp(page, "Sam");
  await expect(message(page, "Your orders from before are in your account.")).toBeVisible();
  await expect(page).toHaveURL("/account");
  await page.getByRole("main").getByRole("link", { name: "Orders 1 order" }).click();
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: number }).first()).toBeVisible();
});

test("the store manager signs in and packs the order of a shopper who signed out", async ({ page }) => {
  await ownManager(page);
  await visit(page, "/sign-in");
  await signUp(page, "Sam");
  await addToCart(page, MIRROR);
  const number = await placeOrder(page);
  await expect(page.getByRole("button", { name: "Pack it" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the store manager" }), "a shopper has no login for it").toHaveCount(0);
  await saved(page);
  await signOut(page);

  await page.getByRole("contentinfo").getByRole("link", { name: "Store manager" }).click();
  const queue = page.getByRole("navigation", { name: "Orders" }).getByRole("button", { name: number });
  await expect(page.getByLabel("User name")).toBeVisible();
  await expect(queue).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("button"), "nothing gives the login away").toHaveText(["Show password", "Sign in"]);
  await signIn(page, MANAGER_LOGIN.name, "true size 25");
  for (const field of ["User name", "Password"]) await expect(page.getByLabel(field, { exact: true })).toHaveAccessibleDescription("Wrong credentials. Check the user name and the password.");
  await expect(page.getByLabel("User name")).toBeFocused();
  await expect(queue).toHaveCount(0);
  await signIn(page, MANAGER_LOGIN.name, MANAGER_LOGIN.password);
  await expect(message(page, "You are signed in as the store manager.")).toBeVisible();
  await queue.click();
  await expect(page.getByText("Your own order, from the account Sam.")).toBeVisible();
  await page.getByRole("button", { name: "Pack it" }).click();
  await expect(message(page, `${number} is packed.`)).toBeVisible();

  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("User name")).toBeVisible();
  await expect(queue).toHaveCount(0);
});

test("when I sign out in one tab, the other tab follows", async ({ page, context }) => {
  await visit(page, "/sign-in");
  await signUp(page, "Sam");
  await expect(page).toHaveURL("/account");
  const second = await context.newPage();
  await visit(second, "/account");
  await expect(second.getByRole("main").getByRole("button", { name: "Sign out" })).toBeVisible();
  await signOut(page);
  await expect(header(second).getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(second.getByRole("main").getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("a review without a name carries the name of my account", async ({ page }) => {
  await visit(page, "/sign-in");
  await signUp(page, "Sam");
  await visit(page, `/p/${mirror.slug}`);
  const reviews = page.locator("#reviews");
  await reviews.getByRole("button", { name: "Write a review" }).click();
  await reviews.locator("label").filter({ has: page.getByRole("radio", { name: "5 stars" }) }).click();
  await reviews.getByLabel("What do you like, and what not?").fill("It hangs straight and shows all of my face.");
  await reviews.getByRole("button", { name: "Post review" }).click();
  await expect(reviews.getByRole("article").filter({ hasText: "It hangs straight" })).toContainText("Sam, ");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("the way to sign in is at the top of the page, also with a long name", async ({ page }) => {
    await visit(page, "/");
    await page.getByRole("banner").getByRole("link", { name: "Sign in" }).click();
    await signUp(page, "Maximiliane von Hohenstaufen");
    await expect(page).toHaveURL("/");
    const mine = page.getByRole("banner").getByRole("link", { name: "Account of Maximiliane von Hohenstaufen" });
    await expect(mine).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await mine.click();
    await expect(page.getByRole("main").getByRole("button", { name: "Sign out" })).toBeVisible();
  });

  test("after the sign-in the store manager starts at the top of the page", async ({ page }) => {
    await ownManager(page);
    await visit(page, "/manager");
    await signIn(page, MANAGER_LOGIN.name, MANAGER_LOGIN.password);
    await expect(page.getByRole("main").getByRole("button", { name: "Sign out" })).toBeInViewport();
  });
});
