import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { CHAIR, SOFA, delivery, expect, measures, money, product, productNamed, reload, saved, store, test, visit } from "./shop";

const chair = product(CHAIR);
const sofa = product(SOFA);
const suitcase = product("bags/meridian-ridged-suitcase");
const size = (name: string) => suitcase.sizes!.find((s) => s.name === name)!;
const carrier = product("pets/top-loading-pet-carrier");
const padlock = product("tools/brass-padlock-set");

/** The name, rating and price block above the choices. */
const top = (page: Page) => page.getByRole("heading", { level: 1 }).locator("..");
const fact = (page: Page, words: string) => page.getByRole("listitem").filter({ hasText: words });
const boughtTogether = (page: Page) => page.getByRole("region", { name: "Often bought with it" }).getByRole("article").first().getByRole("heading").getByRole("link");
const colour = (page: Page, name: string) => page.getByRole("group", { name: /^Colour / }).getByTitle(name, { exact: true });

test("a colour and a size change the photo, the price, the stock and the address", async ({ page }) => {
  await visit(page, `/p/${suitcase.slug}`);
  const photo = page.getByRole("img", { name: `${suitcase.name} in orange`, exact: true });
  await expect(photo).toBeVisible();
  const orange = await photo.getAttribute("src");
  await expect(top(page).getByText(money(suitcase.price))).toBeVisible();

  await colour(page, "Navy").click();
  await expect(page).toHaveURL(/colour=navy/);
  await expect(page.getByRole("img", { name: `${suitcase.name} in navy`, exact: true })).not.toHaveAttribute("src", orange!);
  await expect(page.getByText("Sold out in navy, Cabin")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sold out" })).toBeDisabled();

  await page.getByRole("group", { name: /^Size/ }).getByText("Medium", { exact: true }).click();
  await expect(page).toHaveURL(/colour=navy&size=medium/);
  await expect(top(page).getByText(money(size("Medium").price))).toBeVisible();
  await expect(top(page).getByText(measures(size("Medium")))).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to cart", exact: true }).first()).toBeEnabled();

  await colour(page, "Brick red").click();
  await page.getByRole("group", { name: /^Size/ }).getByText("Large", { exact: true }).click();
  await expect(page.getByText("Only 1 left")).toBeVisible();

  await reload(page);
  await expect(top(page).getByText(money(size("Large").price))).toBeVisible();
  await expect(page.getByRole("radio", { name: "Brick red" })).toBeChecked();
});

test("a product opens on the first size in stock, and another colour keeps the size", async ({ page }) => {
  await visit(page, "/p/snowflake-flannel-duvet-set");
  await expect(page.getByRole("radio", { name: /^Single/ })).toBeChecked();
  await expect(page.getByRole("button", { name: "Add to cart", exact: true }).first()).toBeEnabled();
  await visit(page, `/p/${suitcase.slug}?colour=navy`);
  await expect(page.getByRole("radio", { name: /^Medium/ })).toBeChecked();
  await colour(page, "Brick red").click();
  await expect(page).toHaveURL(/colour=brick-red&size=medium/);
});

test("the other photos show large when I choose them", async ({ page }) => {
  await visit(page, `/p/${chair.slug}`);
  const second = page.getByRole("button", { name: `${chair.name} in peacock blue, seen from the side` });
  await second.click();
  await expect(second).toHaveAttribute("aria-current", "true");
  const large = page.getByRole("img", { name: `${chair.name} in peacock blue, seen from the side`, exact: true });
  await expect.poll(() => large.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(500);
});

const closeUp = (page: Page) => page.getByRole("dialog", { name: "Close-up" });
const enlarge = (page: Page) => page.getByRole("button", { name: /^Enlarge photo/ });

test("a photo opens large, I go through the photos and come back to the one I looked at", async ({ page }) => {
  await visit(page, `/p/${chair.slug}`);
  const thumbs = page.getByRole("region", { name: "Photos" }).getByRole("listitem").getByRole("button");
  const count = await thumbs.count();
  const photoOf = (n: number) => closeUp(page).getByText(`Photo ${n} of ${count}`);
  await enlarge(page).click();
  await expect(photoOf(1)).toBeVisible();
  await closeUp(page).getByRole("button", { name: "Previous photo" }).click();
  await expect(photoOf(count)).toBeVisible();
  await closeUp(page).getByRole("button", { name: "Next photo" }).click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(photoOf(2)).toBeVisible();

  const photo = closeUp(page).getByRole("button", { name: /^Zoom/ });
  const wide = () => photo.evaluate((el) => el.clientWidth / el.parentElement!.clientWidth);
  await photo.click();
  await expect(photo).toHaveAccessibleName(/^Zoom out of/);
  expect(await wide()).toBe(2);
  await page.keyboard.press("ArrowRight");
  await expect(photo).toHaveAccessibleName(/^Zoom in on/);
  expect(await wide()).toBe(1);
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(closeUp(page)).toBeHidden();
  await expect(enlarge(page)).toBeFocused();
  await expect(enlarge(page)).toHaveAccessibleName(`Enlarge photo 3 of ${count}`);
  await expect(thumbs.nth(2)).toHaveAttribute("aria-current", "true");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the name, the price and the whole photo with its rods are on the first screen", async ({ page }) => {
    for (const id of [CHAIR, "sport/long-foam-roller", "shoes/regent-cap-toe-oxford"]) {
      const thing = product(id);
      await visit(page, `/p/${thing.slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
      await expect(top(page).getByText(money(thing.price))).toBeInViewport({ ratio: 1 });
      const rods = page.locator("svg.rods text");
      await expect(rods.first()).toBeVisible();
      for (const label of await rods.all()) await expect(label).toBeInViewport({ ratio: 1 });
    }
  });

  test("the close-up fits, and a swipe changes the photo on the page and in the close-up", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium can send a moving finger");
    await visit(page, `/p/${sofa.slug}`);
    const finger = await page.context().newCDPSession(page);
    /** A finger that moves to the left over the middle of this element. */
    const swipe = async (on: Locator) => {
      const { x, y, width, height } = (await on.boundingBox())!;
      const at = (dx: number) => [{ x: x + width / 2 + dx, y: y + height / 2 }];
      await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(60) });
      await finger.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(-60) });
      await finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await swipe(enlarge(page));
    await expect(enlarge(page)).toHaveAccessibleName(/^Enlarge photo 2 of/);
    await expect(closeUp(page)).toBeHidden();

    // Chromium can drop a tap that comes a few milliseconds after a swipe.
    await expect(async () => {
      await enlarge(page).tap();
      await expect(closeUp(page)).toBeVisible({ timeout: 1000 });
    }).toPass();
    await swipe(closeUp(page).getByRole("button", { name: /^Zoom in on/ }));
    await expect(closeUp(page).getByText(/^Photo 3 of/)).toBeVisible();
    // The swipe is not also a tap: the photo stays at its normal size.
    await expect(closeUp(page).getByRole("button", { name: /^Zoom out/ })).toHaveCount(0);
    for (const control of [...(await closeUp(page).getByRole("button").all()), closeUp(page).getByText(/^Photo 3 of/)]) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    expect(await closeUp(page).evaluate((el) => [el.scrollWidth, el.scrollHeight])).toEqual([390, 844]);
    expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  });
});

test("a small thing shows at its real size after I measure the screen", async ({ page }) => {
  await visit(page, `/p/${padlock.slug}`);
  await page.getByRole("button", { name: "Real size" }).click();
  await page.getByRole("slider", { name: "Size of the card on this screen" }).fill("4");
  await page.getByRole("button", { name: "It matches" }).click();
  await expect(page.getByRole("img", { name: `${padlock.name} in its real size` })).toBeVisible();
  await expect(page.getByText("This is the real size on your screen.")).toBeVisible();
});

test("the page says when it comes and what delivery costs", async ({ page }) => {
  await page.clock.setFixedTime("2026-03-02T12:00:00Z");
  const standard = delivery("standard");
  const large = delivery("two-person");

  await visit(page, `/p/${carrier.slug}`);
  await expect(fact(page, "delivery,")).toContainText(`${money(standard.price * 100)} delivery, Thu, Mar 5 to Mon, Mar 9. Free from $${standard.freeFrom}.`);
  await visit(page, `/p/${chair.slug}`);
  await expect(fact(page, "Free delivery")).toContainText("Free delivery, Thu, Mar 5 to Mon, Mar 9.");
  await visit(page, `/p/${sofa.slug}`);
  await expect(fact(page, "delivery,")).toContainText(`${money(large.price * 100)} delivery, Tue, Mar 10 to Fri, Mar 13. Free from $${large.freeFrom}.`);
});

test("the page gives the return terms", async ({ page }) => {
  await visit(page, `/p/${chair.slug}`);
  await expect(fact(page, "to send it back")).toContainText(`${store.returns.days} days to send it back.`);
  await page.getByRole("link", { name: "How returns work" }).click();
  await expect(page).toHaveURL("/help#returns");
  await expect(page.getByRole("heading", { name: "Returns", exact: true })).toBeInViewport();
});

test("the size view puts it next to a person, a door and a bank card", async ({ page }) => {
  await visit(page, `/p/${chair.slug}`);
  await page.getByRole("button", { name: "Next to…" }).click();
  const drawing = (thing: string) => page.getByRole("img", { name: `${chair.name} next to: ${thing} high` });
  await expect(drawing("You, 170 cm")).toBeVisible();
  const things = page.getByRole("group", { name: "Next to" });
  await things.getByRole("button", { name: "Door" }).click();
  await expect(drawing("Door, 203 cm")).toBeVisible();
  await things.getByRole("button", { name: "Bank card" }).click();
  await expect(drawing("Bank card, 5.4 cm")).toBeVisible();
});

test("the tables give the measures and the facts", async ({ page }) => {
  await visit(page, `/p/${chair.slug}`);
  const table = page.getByRole("region", { name: "Measures" }).getByRole("row");
  for (const [name, value] of [["Width", `${chair.size.w} cm`], ["Depth", `${chair.size.d} cm`], ["Height", `${chair.size.h} cm`], ["Weight", `${chair.size.kg} kg`]] as const) {
    await expect(table.filter({ hasText: name })).toContainText(value);
  }
  const details = page.getByRole("region", { name: "Details" });
  for (const [name, value] of Object.entries(chair.specs)) {
    await expect(details.getByRole("term").filter({ hasText: name }).locator("..").getByRole("definition")).toHaveText(value);
  }
});

test("I can read the spread of ratings, write a review and remove it", async ({ page }) => {
  await visit(page, `/p/${chair.slug}`);
  const reviews = page.getByRole("region", { name: "Reviews" });
  const spread = reviews.getByRole("table").getByRole("row");
  await expect(spread).toHaveCount(5);
  const sum = async () => (await reviews.getByRole("table").getByRole("cell").allInnerTexts()).reduce((all, cell) => all + Number(cell), 0);
  const before = await sum();
  await expect(reviews.getByText(`${before} ratings`)).toBeVisible();

  await reviews.getByRole("button", { name: "Write a review" }).click();
  await reviews.getByRole("button", { name: "Post review" }).click();
  await expect(reviews.getByRole("alert")).toHaveText("Choose how many stars you give.");
  await reviews.locator("label").filter({ has: page.getByRole("radio", { name: "4 stars" }) }).click();
  await reviews.getByLabel("Title").fill("Fits by the window");
  await reviews.getByLabel("What is good, what is not?").fill("The seat is firm and the frame is quiet.");
  await reviews.getByRole("button", { name: "Post review" }).click();

  const mine = reviews.getByRole("article").filter({ hasText: "Fits by the window" });
  await expect(mine).toContainText("The seat is firm and the frame is quiet.");
  await expect(reviews.getByText(`${before + 1} ratings`)).toBeVisible();
  await saved(page);
  await reload(page);
  await mine.getByRole("button", { name: "Delete my review" }).click();
  await expect(mine).toBeHidden();
  await expect(reviews.getByText(`${before} ratings`)).toBeVisible();
});

test("a sold out product cannot go in the cart", async ({ page }) => {
  await visit(page, `/p/${padlock.slug}`);
  await expect(page.getByText("Sold out in brass")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sold out" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Add to cart", exact: true })).toHaveCount(0);
});

test("the 3D view loads its library and model only when I ask for it", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(new URL(r.url()).pathname));
  const heavy = () => asked.filter((path) => /model-viewer|\.glb$/.test(path));
  await visit(page, `/p/${chair.slug}`);
  await page.waitForLoadState("networkidle");
  expect(heavy()).toEqual([]);
  await page.getByRole("button", { name: "3D" }).click();
  if (!(await page.evaluate(() => document.createElement("canvas").getContext("webgl2")))) {
    await expect(page.getByText("This browser cannot show 3D.")).toBeVisible();
    return expect(heavy()).toEqual([]);
  }
  await expect.poll(() => heavy().some((path) => path.endsWith(".glb"))).toBe(true);
  expect(heavy().some((path) => path.endsWith(".js"))).toBe(true);
});

test("things that are often bought together stand under the product", async ({ page }) => {
  await visit(page, `/p/${suitcase.slug}`);
  const cards = page.getByRole("region", { name: "Often bought with it" }).getByRole("article");
  await expect(cards.first()).toBeVisible();
  for (const name of await cards.getByRole("heading").allInnerTexts()) {
    expect(name).not.toBe(suitcase.name);
    await expect(cards.getByRole("link", { name, exact: true })).toHaveAttribute("href", `/p/${productNamed(name).slug}`);
  }
});

test("a thing that is often bought together opens without an error", async ({ page }) => {
  await visit(page, `/p/${suitcase.slug}`);
  const link = boughtTogether(page);
  const name = await link.innerText();
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
});

test("the store remembers what I looked at", async ({ page }) => {
  await visit(page, `/p/${suitcase.slug}`);
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Suitcases" }).click();
  const other = page.getByRole("region", { name: "Products" }).getByRole("article").filter({ hasNotText: suitcase.name }).first().getByRole("heading").getByRole("link");
  const name = await other.innerText();
  await other.click();
  await expect(page.getByRole("region", { name: "You looked at" }).getByRole("heading", { name: suitcase.name })).toBeVisible();
  await page.getByRole("link", { name: "Yardstick, home page" }).click();
  const row = page.getByRole("region", { name: "Continue where you stopped" });
  await expect(row.getByRole("article").getByRole("heading")).toHaveText([name, suitcase.name]);
  await saved(page);
  await reload(page);
  await expect(row.getByRole("article").getByRole("heading")).toHaveText([name, suitcase.name]);
});
