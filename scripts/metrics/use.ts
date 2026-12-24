// What a shopper does, at 375 px: things to tap, the answer to a filter, and the steps to a goal.
import { chromium, type Locator, type Page } from "@playwright/test";
import { readCatalog } from "../catalog/read.ts";
import { row, withPreview } from "./report.ts";

const PHONE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" } as const;
const ADDRESS: Record<string, string> = { email: "pat@example.com", name: "Pat Doe", line1: "1 Test Street", line2: "Flat 2", city: "Portland", region: "Oregon", postcode: "97205", country: "US" };

/** The shorter side of the area that takes a tap, for each control. A link inside a sentence does not count. */
const targets = (page: Page) => page.evaluate(() => {
  const sizes: number[] = [];
  for (const e of document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [role=slider]")) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest("[aria-hidden=true]")) continue;
    const inText = e.tagName === "A" && getComputedStyle(e).display === "inline" && e.parentElement!.textContent.trim().length > e.textContent.trim().length + 12;
    if (inText) continue;
    // A ::after layer can make the area larger than the control: over its parent (inset 0), or around itself.
    const layer = getComputedStyle(e, "::after");
    const has = layer.content !== "none" && layer.position === "absolute";
    const placed = getComputedStyle(e).position !== "static";
    const over = has && layer.inset === "0px" ? ((placed ? e : e.offsetParent) ?? e) : null;
    const box = (over ?? e.closest("label") ?? e).getBoundingClientRect();
    const grown = has && !over && placed;
    const width = Math.max(box.width, (grown && parseFloat(layer.width)) || 0);
    const height = Math.max(box.height, (grown && parseFloat(layer.height)) || 0);
    if (width >= 2 && height >= 2 && box.right >= 0 && box.left <= innerWidth) sizes.push(Math.round(Math.min(width, height)));
  }
  return sizes;
});

/** Milliseconds from a click on a filter until the new count is drawn. */
const filterClick = (box: Locator) => box.evaluate((input: HTMLInputElement) => new Promise<number>((done, fail) => {
  const start = performance.now();
  new MutationObserver((_, observer) => {
    observer.disconnect();
    requestAnimationFrame(() => setTimeout(() => done(performance.now() - start)));
  }).observe(document.querySelector(".total")!, { subtree: true, childList: true, characterData: true });
  setTimeout(() => fail(new Error("A filter click did not change the number of results.")), 10_000);
  input.click();
}));

/** A shopper who counts. A page is a new address. */
function counter(page: Page) {
  const count = { clicks: 0, fields: 0, pages: new Set<string>() };
  const here = () => count.pages.add(new URL(page.url()).pathname);
  return {
    count,
    here,
    async click(target: Locator) {
      here();
      await target.click();
      count.clicks++;
      await page.waitForTimeout(400);
      here();
    },
    async type(target: Locator, text: string) {
      if ((await target.evaluate((e) => e.tagName)) === "SELECT") await target.selectOption(text);
      else await target.fill(text);
      count.fields++;
    },
  };
}

/** From the cart button to a placed order. Fills each address field that the page shows empty, or all of them. */
async function checkOut(page: Page, shopper: ReturnType<typeof counter>, everyField: boolean) {
  await shopper.click(page.getByRole("link", { name: "Go to checkout" }));
  await page.locator("#f-email").waitFor();
  for (const [id, text] of Object.entries(ADDRESS)) {
    const field = page.locator(`#f-${id}`);
    if (everyField || !(await field.inputValue())) await shopper.type(field, text);
  }
  await shopper.click(page.getByRole("button", { name: "Place demo order" }));
  await page.waitForURL(/\/orders\//);
  shopper.here();
}

export const use = () => withPreview(async (base) => {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ ...PHONE, baseURL: base })).newPage();
    const open = (path: string) => page.goto(path, { waitUntil: "networkidle" });

    const { products } = readCatalog().catalog;
    const photos = products.map((p) => p.colours.reduce((sum, c) => sum + c.photos.length, 0)).sort((a, b) => a - b);
    const few = photos.filter((n) => n < 3).length;
    row("Real photos per product", `median ${photos[photos.length >> 1]}, least ${photos[0]}, ${few} of ${photos.length} products under 3`, "3 or more", !few);

    await open("/");
    const sizes = await targets(page);
    const tiny = sizes.filter((s) => s < 24).length;
    const big = sizes.filter((s) => s >= 44).length;
    row("Tap targets under 24 px on the home page at 375 px", `${tiny} of ${sizes.length}`, "0", !tiny);
    row("Main controls of 44 px or more on the home page at 375 px", `${big} of ${sizes.length} (${Math.round((100 * big) / sizes.length)} %)`, "90 % or more", big >= 0.9 * sizes.length);

    const slow = await page.context().newCDPSession(page);
    await slow.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await open("/d/furniture");
    await page.getByRole("button", { name: /^Filter/ }).click();
    const boxes = page.locator("dialog[open] input[type=checkbox]");
    const times: number[] = [];
    // Five filters, each on and off, four times.
    for (let i = 0; i < 40; i++) times.push(await filterClick(boxes.nth((i >> 1) % 5)));
    const p95 = times.sort((a, b) => a - b)[Math.ceil(0.95 * times.length) - 1]!;
    row("Time from a filter click to new results (95th percentile, 4x slower CPU)", `${Math.round(p95)} ms`, "under 100 ms", p95 < 100);
    await slow.send("Emulation.setCPUThrottlingRate", { rate: 1 });

    await open("/p/ambrose-spindle-armchair");
    const first = counter(page);
    await first.click(page.getByRole("button", { name: "Add to cart", exact: true }).first());
    await first.click(page.getByRole("banner").getByRole("link", { name: /^Cart/ }));
    await checkOut(page, first, true);
    const { clicks, fields, pages } = first.count;
    row("Steps from product page to placed order, new visitor", `${fields} fields, ${pages.size} screens, ${clicks} clicks`, "8 fields or fewer, 4 screens or fewer", fields <= 8 && pages.size <= 4);

    await open("/orders");
    const again = counter(page);
    await again.click(page.getByRole("button", { name: "Buy again" }).first());
    await checkOut(page, again, false);
    const extra = again.count.fields ? ` and ${again.count.fields} fields` : "";
    row("Steps to buy the same thing again", `${again.count.clicks} clicks${extra}`, "2 clicks", again.count.clicks <= 2 && !extra);

    await open("/");
    const fit = counter(page);
    await fit.click(page.getByRole("link", { name: "Will it fit?" }).filter({ visible: true }).first());
    const width = page.getByRole("textbox", { name: /width/i }).first();
    await fit.click(width);
    await fit.type(width, "90");
    await width.press("Tab");
    await page.getByRole("button", { name: /^Put it in/ }).first().waitFor();
    row("Clicks to list everything that fits a 90 cm gap", `${fit.count.clicks} clicks and ${fit.count.fields} field`, "3", fit.count.clicks <= 3);
  } finally {
    await browser.close();
  }
});
