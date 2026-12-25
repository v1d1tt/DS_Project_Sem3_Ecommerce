// The keyboard and motion: a visible focus at every stop, Escape, and a still page for those who ask for it.
import type { Page } from "@playwright/test";
import { expect, mounted, ready, test, used } from "./shop";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const TABBED = ["/", "/d/furniture", "/p/ambrose-spindle-armchair", "/fit", "/cart", "/checkout", "/orders/:number", "/sign-in", "/manager"];
const ORDER = "/orders/:number";
const PHONE = { width: 390, height: 844 };

/** What is wrong with the place that has the focus now, or null when the focus has left the page. */
function focused(page: Page) {
  return page.evaluate(async () => {
    // The page scrolls to the focus one frame later in some browsers, and a link that slides into view must arrive.
    await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
    await Promise.all(document.getAnimations().map((a) => a.finished));
    const e = document.activeElement as HTMLElement | null;
    if (!e || e === document.body) return null;
    const ringed = (style: CSSStyleDeclaration) => style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2;
    const label = e.closest("label");
    const own = e.getBoundingClientRect();
    const box = own.width < 3 && label ? label.getBoundingClientRect() : own;
    const seen = ringed(getComputedStyle(e)) || ringed(getComputedStyle(e, "::after")) || !!label?.matches(":has(:focus-visible)")
      // The drawing on the home page has its own frame, and a slider draws its frame on the thumb.
      || (e.matches("a.thing") && !!document.querySelector("svg.stage rect"))
      || [...e.querySelectorAll("image")].some((i) => getComputedStyle(i).filter !== "none")
      || (e.matches("input[type=range]") && [...document.styleSheets].some((s) => [...s.cssRules].some((r) => /focus.*slider-thumb/.test((r as CSSStyleRule).selectorText ?? ""))));
    const inside = box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
    const free = [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.15], [0.5, 0.85]].some(([x, y]) => {
      const top = document.elementFromPoint(box.left + box.width * x!, box.top + box.height * y!);
      return !!top && (e.contains(top) || top.contains(e) || !!label?.contains(top) || !!e.offsetParent?.contains(top));
    });
    const name = `${e.tagName} ${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}`;
    const fault = !seen ? "no frame" : !inside ? "outside the window" : !free ? "covered" : "";
    return { at: `${name} ${Math.round(box.left)},${Math.round(box.top + scrollY)}`, fault: fault && `${fault}: ${name}` };
  });
}

async function walk(page: Page) {
  // Safari on a Mac goes to links only with the Option key.
  const safari = process.platform === "darwin" && page.context().browser()!.browserType().name() === "webkit";
  const faults = new Set<string>();
  let stops = 0;
  for (let last = ""; stops < 170; stops++) {
    await page.keyboard.press(safari ? "Alt+Tab" : "Tab");
    const stop = await focused(page);
    if (!stop || stop.at === last) break;
    last = stop.at;
    if (stop.fault) faults.add(stop.fault);
  }
  expect(stops).toBeGreaterThan(10);
  expect([...faults]).toEqual([]);
}

used.describe("with the keyboard", () => {
  used.use({ viewport: { width: 1280, height: 800 } });

  for (const path of TABBED) {
    used(`the Tab key shows where I am on ${path}`, async ({ page, usedShop }) => {
      await ready(page, path, usedShop.order);
      await walk(page);
    });
  }
});

used("the Tab key shows where I am on a product page in a low window", async ({ page, usedShop }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page, "/p/ambrose-spindle-armchair", usedShop.order);
  await walk(page);
});

used("Escape closes the menu and gives the focus back", async ({ page, usedShop }) => {
  await ready(page, "/d/furniture", usedShop.order);
  const shop = page.getByRole("button", { name: "Shop", exact: true });
  await shop.click();
  await page.getByRole("button", { name: "Lighting" }).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Lighting" })).toBeHidden();
  await expect(shop).toBeFocused();
});

used("Escape closes the suggestions and the focus stays in the search field", async ({ page, usedShop }) => {
  await ready(page, "/d/furniture", usedShop.order);
  const search = page.getByRole("combobox", { name: "Search products" });
  await search.fill("lamp");
  const list = page.getByRole("listbox", { name: "Suggestions" });
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(search).toBeFocused();
});

used("Escape closes a question and gives the focus back", async ({ page, usedShop }) => {
  await ready(page, ORDER, usedShop.order);
  const cancel = page.getByRole("button", { name: "Cancel order" });
  await cancel.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(cancel).toBeFocused();
});

used.describe("on a small screen", () => {
  used.use({ viewport: PHONE });

  used("Escape closes the filter sheet and gives the focus back", async ({ page, usedShop }) => {
    await ready(page, "/d/furniture", usedShop.order);
    const filter = page.getByRole("button", { name: /^Filter/ });
    await filter.press("Enter");
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(filter).toBeFocused();
  });
});

/** Each place of the home drawing until it moved ten times, or for a second. */
async function places(page: Page) {
  await page.goto("/");
  await mounted(page);
  return page.evaluate(() => new Promise<number>((done) => {
    const seen = new Set<string>();
    const start = performance.now();
    const look = () => {
      seen.add(document.querySelector("svg[aria-label='Products side by side at one scale'] > g")!.getAttribute("transform")!);
      // The drawing starts to move after 650 ms, so a still drawing is watched past that.
      if (seen.size <= 10 && performance.now() - start < 1100) requestAnimationFrame(look);
      else done(seen.size);
    };
    requestAnimationFrame(look);
  }));
}

test("with reduced motion the drawing on the home page stands still", async ({ page }) => {
  expect(await places(page)).toBe(1);
  const long = await page.evaluate(() => document.getAnimations().filter((a) => Number(a.effect?.getTiming().duration) > 1).length);
  expect(long).toBe(0);
});

test("the drawing on the home page fits when the window changes while the page starts", async ({ page }) => {
  // A busy Safari does this. The height changes after the drawing measured itself, and before the browser reports the first size.
  await page.addInitScript(() => {
    const live = new MutationObserver(() => {
      live.disconnect();
      document.querySelector<HTMLElement>(".lineup")!.style.height = "50rem";
    });
    live.observe(document, { subtree: true, attributeFilter: ["viewBox"] });
  });
  await page.goto("/");
  await mounted(page);
  const things = page.getByRole("group", { name: "Products side by side at one scale" }).getByRole("link");
  const [first, last] = [await things.first().boundingBox(), await things.last().boundingBox()];
  expect(first!.x, "the smallest product").toBeGreaterThan(0);
  expect(last!.x + last!.width, "the largest product").toBeLessThan(page.viewportSize()!.width);
});

test.describe("with motion allowed", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("the drawing on the home page moves", async ({ page }) => {
    expect(await places(page)).toBeGreaterThan(10);
  });
});
