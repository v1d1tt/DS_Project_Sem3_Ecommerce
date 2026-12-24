// Every kind of page, with a shop that holds a cart, saved things, a comparison and an order.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, mounted, test, used } from "./shop";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const PAGES = [
  "/", "/d/furniture", "/d/furniture/sofas", "/d/shoes?colour=black&view=scale", "/search?q=lamp%20under%20%2460", "/search?q=zzzzqqq", "/deals", "/new",
  "/p/ambrose-spindle-armchair", "/p/quadra-geometric-suitcase", "/fit", "/cart", "/checkout", "/orders", "/orders/:number", "/saved", "/compare", "/account",
  "/manager", "/manager?view=stock", "/manager?view=sales", "/help", "/measure", "/credits", "/terms", "/privacy", "/no-such-page",
];
const TABBED = ["/", "/d/furniture", "/p/ambrose-spindle-armchair", "/fit", "/cart", "/checkout", "/orders/:number", "/manager"];
const ORDER = "/orders/:number";
const PHONE = { width: 390, height: 844 };
const DESK = { width: 1440, height: 900 };

async function ready(page: Page, path: string, order: string) {
  await page.goto(path.replace(":number", order));
  await mounted(page);
  await page.waitForLoadState("networkidle");
}
const missing = (path: string) => (path === "/no-such-page" ? [/status (of )?404/i, /404 .*no-such-page/] : []);

async function axe(page: Page, skip: string[] = []) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).disableRules(skip).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
}

interface State { name: string; path: string; phoneOnly?: boolean; skip?: string[]; open: (page: Page) => Promise<unknown> }
const STATES: State[] = [
  {
    name: "the store menu", path: "/d/furniture", open: async (page) => {
      await page.getByRole("button", { name: "Shop", exact: true }).click();
      await expect(page.getByRole("button", { name: "Lighting" })).toBeVisible();
    },
  },
  {
    // The open list covers a part of the buttons behind it, so their size is not judged here.
    name: "the search suggestions", path: "/d/furniture", skip: ["target-size"], open: async (page) => {
      await page.getByRole("combobox", { name: "Search products" }).fill("lamp");
      await expect(page.getByRole("listbox", { name: "Suggestions" }).getByRole("option").first()).toBeVisible();
    },
  },
  {
    name: "the filter sheet", path: "/d/furniture", phoneOnly: true, open: async (page) => {
      await page.getByRole("button", { name: /^Filter/ }).click();
      await expect(page.getByRole("dialog", { name: "Filters" })).toBeVisible();
    },
  },
  {
    name: "a large photo", path: "/p/ambrose-spindle-armchair", open: async (page) => {
      const side = page.getByRole("button", { name: /seen from the side$/ });
      await side.click();
      await expect(side).toHaveAttribute("aria-current", "true");
    },
  },
  {
    name: "a question", path: ORDER, open: async (page) => {
      await page.getByRole("button", { name: "Cancel the order" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    name: "a message", path: "/p/ambrose-spindle-armchair", open: async (page) => {
      await page.getByRole("button", { name: "Add to cart", exact: true }).first().click();
      await expect(page.getByRole("status").getByRole("paragraph")).toBeVisible();
    },
  },
];

// One load for each page: axe at a desk and on a phone, and no sideways scroll at any width between.
for (const path of PAGES) {
  used(`${path} passes axe and never scrolls sideways`, async ({ page, trouble, usedShop }) => {
    trouble.allow(...missing(path));
    await page.setViewportSize(DESK);
    await ready(page, path, usedShop.order);
    await axe(page);
    for (const width of [320, 375, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const wide = await page.evaluate(() => new Promise<number>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(document.documentElement.scrollWidth)))));
      expect(wide, `at ${width} px`).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize(PHONE);
    // The comparison bar stays at the lower edge. At the end of the page it covers no control.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await axe(page);
  });
}

for (const [screen, viewport] of [["a phone", PHONE], ["a desk", DESK]] as const) {
  used.describe(`on ${screen}`, () => {
    used.use({ viewport });

    for (const state of STATES) {
      if (state.phoneOnly && viewport !== PHONE) continue;
      used(`axe finds nothing with ${state.name} open`, async ({ page, usedShop }) => {
        await ready(page, state.path, usedShop.order);
        await state.open(page);
        await axe(page, state.skip);
      });
    }
  });
}

/** The area that takes a tap, for each control on the page. A link in running text is left out. */
function controls(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [role=slider]")].flatMap((e) => {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest("[aria-hidden=true]")) return [];
    if (e.tagName === "A" && getComputedStyle(e).display === "inline" && e.parentElement!.textContent!.trim().length > e.textContent!.trim().length + 12) return [];
    // An ::after box can make the area larger than the drawing: over the parent card, or around the control.
    const after = getComputedStyle(e, "::after");
    const extra = after.content !== "none" && after.position === "absolute";
    const placed = getComputedStyle(e).position !== "static";
    const stretched = extra && after.inset === "0px";
    const area = ((stretched ? (placed ? e : e.offsetParent) : e.closest("label")) ?? e).getBoundingClientRect();
    const w = Math.max(area.width, extra && !stretched && placed ? parseFloat(after.width) : 0);
    const h = Math.max(area.height, extra && !stretched && placed ? parseFloat(after.height) : 0);
    if (w < 2 || h < 2 || area.right < 0 || area.left > innerWidth) return [];
    // Colour dots and size rods are drawings that show a size or a colour. They have their own shape.
    const drawing = e.matches("article button[aria-pressed][title], [class*=len-]");
    return [{ name: `${e.tagName} ${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}`, w: Math.round(w), h: Math.round(h), drawing }];
  }));
}

used.describe("with a finger", () => {
  used.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  used("on a phone no control is tiny and 9 in 10 main controls are 44 px high", async ({ context, trouble, usedShop }) => {
    trouble.allow(...missing("/no-such-page"));
    const queue = [...PAGES];
    const all: (Awaited<ReturnType<typeof controls>>[number] & { path: string })[] = [];
    await Promise.all([1, 2, 3, 4].map(async () => {
      const page = await context.newPage();
      for (let path = queue.shift(); path; path = queue.shift()) {
        await ready(page, path, usedShop.order);
        all.push(...(await controls(page)).map((c) => ({ ...c, path: path! })));
      }
    }));
    expect(all.filter((c) => Math.min(c.w, c.h) < 24), "under 24 px").toEqual([]);
    const main = all.filter((c) => !c.drawing);
    expect(main.length).toBeGreaterThan(1000);
    const low = main.filter((c) => c.h < 44);
    expect(low.length / main.length, low.map((c) => `${c.h} px on ${c.path}: ${c.name}`).join("\n")).toBeLessThanOrEqual(0.1);
  });
});

/** What is wrong with the place that has the focus now, or null when the focus has left the page. */
function focused(page: Page) {
  return page.evaluate(async () => {
    // A link that slides into view on focus must arrive first.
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
  const faults = new Set<string>();
  let stops = 0;
  for (let last = ""; stops < 170; stops++) {
    await page.keyboard.press("Tab");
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

// FAULT: on a product page in a window 720 px high, the "Will it fit?" line gets the focus below the window.
used.fixme("the Tab key shows where I am on a product page in a low window", async ({ page, usedShop }) => {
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
  const cancel = page.getByRole("button", { name: "Cancel the order" });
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
      seen.add(document.querySelector("svg[aria-label='Products next to each other at one scale'] > g")!.getAttribute("transform")!);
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

test.describe("with motion allowed", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("the drawing on the home page moves", async ({ page }) => {
    expect(await places(page)).toBeGreaterThan(10);
  });
});

used.describe("on a small touch phone", () => {
  used.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });

  used("no text leaves its box and the department links do not overlap", async ({ page, usedShop }) => {
    const faults: string[] = [];
    for (const path of ["/", "/d/furniture", "/p/ambrose-spindle-armchair", "/cart", "/checkout", "/manager"]) {
      await ready(page, path, usedShop.order);
      faults.push(...(await page.evaluate(() => {
        const name = (e: Element) => e.textContent!.trim().replace(/\s+/g, " ").slice(0, 30);
        // The text itself is measured: the larger tap area around a link is no fault, nor is a count badge set at a corner.
        const leaves = (e: HTMLElement) => {
          const box = e.getBoundingClientRect();
          const texts = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
          for (let text = texts.nextNode(); text; text = texts.nextNode()) {
            let apart = false;
            for (let part = text.parentElement!; part !== e; part = part.parentElement!) apart ||= getComputedStyle(part).position === "absolute";
            const range = document.createRange();
            range.selectNodeContents(text);
            if (!apart && text.textContent!.trim() && [...range.getClientRects()].some((r) => r.left < box.left - 2 || r.right > box.right + 2)) return true;
          }
          return false;
        };
        const wide = [...document.querySelectorAll<HTMLElement>("a, button, label, h1, h2, h3, h4, p")].filter((e) => {
          const s = getComputedStyle(e);
          return e.checkVisibility({ visibilityProperty: true }) && s.display !== "inline" && s.overflowX === "visible" && e.clientWidth > 1 && leaves(e);
        }).map((e) => `text leaves its box: ${name(e)}`);
        // Where the words of each link are, which is wider than the link when they do not fit in it.
        const bar = [...document.querySelectorAll("header .rows a")].map((e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          return { e, r: range.getBoundingClientRect() };
        }).filter((a) => a.r.width > 0);
        const over = bar.flatMap((a, i) => bar.slice(i + 1)
          .filter((b) => Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1)
          .map((b) => `links overlap: ${name(a.e)} and ${name(b.e)}`));
        return bar.length ? [...wide, ...over] : ["no department links found"];
      })).map((fault) => `${path}: ${fault}`));
    }
    expect(faults).toEqual([]);
  });
});
