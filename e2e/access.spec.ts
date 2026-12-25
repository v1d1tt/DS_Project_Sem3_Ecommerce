// Every kind of page, with a shop that holds a cart, saved things, a comparison and an order.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, ready, signIn, test, used } from "./shop";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const PAGES = [
  "/", "/d/furniture", "/d/furniture/sofas", "/d/shoes?colour=black&view=scale", "/search?q=lamp%20under%20%2460", "/search?q=zzzzqqq", "/deals", "/new",
  "/p/ambrose-spindle-armchair", "/p/quadra-geometric-suitcase", "/fit", "/cart", "/checkout", "/orders", "/orders/:number", "/saved", "/compare", "/sign-in", "/account",
  "/manager", "/manager?view=stock", "/manager?view=sales", "/help", "/measure", "/credits", "/terms", "/privacy", "/no-such-page",
];
const ORDER = "/orders/:number";
const PHONE = { width: 390, height: 844 };
const DESK = { width: 1440, height: 900 };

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
      await page.getByRole("button", { name: "Cancel order" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    name: "a sign-in that is not right", path: "/sign-in", open: async (page) => {
      await signIn(page, "", "short", "Create account");
      await expect(page.getByText("Enter a user name.")).toBeVisible();
    },
  },
  {
    name: "an account", path: "/sign-in", open: async (page) => {
      await signIn(page, "Sam", "true size 24", "Create account");
      await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
      await expect(page.getByRole("main").getByRole("button", { name: "Sign out" })).toBeVisible();
    },
  },
  {
    name: "the sign-in of the store manager", path: "/manager", open: async (page) => {
      await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
      await signIn(page, "Sam", "true size 25");
      await expect(page.getByRole("alert")).toHaveText("Wrong credentials. Check the user name and the password.");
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

  used("each size button on the home page is 44 px or more both ways", async ({ page, usedShop }) => {
    await ready(page, "/", usedShop.order);
    for (const width of [320, 375, 430]) {
      await page.setViewportSize({ width, height: 812 });
      const sizes = await page.getByRole("group", { name: "Pick a size" }).getByRole("button").evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }));
      expect(sizes.length).toBe(10);
      expect(Math.min(...sizes), `at ${width} px`).toBeGreaterThanOrEqual(44);
    }
  });

  used("a tap on the picture of a department opens the department", async ({ page, usedShop }) => {
    await ready(page, "/", usedShop.order);
    await page.getByRole("region", { name: /^Twelve departments/ }).locator(".block").filter({ has: page.getByRole("link", { name: "Lighting" }) }).locator(".sign").tap({ force: true });
    await expect(page).toHaveURL("/d/lighting");
  });
});

used.describe("on a small touch phone", () => {
  used.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });

  used("no text leaves its box and the department links do not overlap", async ({ page, usedShop }) => {
    const faults: string[] = [];
    for (const path of ["/", "/d/furniture", "/p/ambrose-spindle-armchair", "/cart", "/checkout", "/sign-in", "/manager"]) {
      await ready(page, path, usedShop.order);
      const found = (await page.evaluate(() => {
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
        return [...wide, ...over, `${bar.length ? "has" : "no"} department links`];
      })).map((fault) => `${path}: ${fault}`);
      // On the way to buy a phone has no department links, because the menu has them too.
      const bare = /^\/(p\/|cart|checkout)/.test(path);
      faults.push(...found.filter((fault) => fault !== `${path}: ${bare ? "no" : "has"} department links`));
    }
    expect(faults).toEqual([]);
  });
});

test("in high contrast colours the measures and the chosen button can be read", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Safari has no high contrast colours.");
  await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
  const colours = (selector: string) => page.locator(selector).first().evaluate((e) => {
    const { fill, color, backgroundColor } = getComputedStyle(e);
    return { fill, color, backgroundColor, text: getComputedStyle(document.body).color };
  });
  for (const [path, text] of [["/", ".marks text"], ["/p/ambrose-spindle-armchair", ".stage text"]] as const) {
    await ready(page, path, "");
    const { fill, text: ink } = await colours(text);
    expect(fill, `${path}: a measure in the colour of all text`).toBe(ink);
  }
  const { color, backgroundColor } = await colours('[aria-pressed="true"]');
  expect(color).not.toBe(backgroundColor);
});
