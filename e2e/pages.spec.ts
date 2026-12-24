import { readFileSync } from "node:fs";
import type { APIRequestContext } from "@playwright/test";
import { CHAIR, expect, product, test } from "./shop";

const chair = product(CHAIR);
const HOST = "https://yardstick-store.vercel.app";
const hosting = JSON.parse(readFileSync("vercel.json", "utf8")) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
/** Words of the engine room. A shopper never needs them. "tries" is left out: it is an everyday verb. */
const INSIDE = /\b(trie|heaps?|AVL|graphs?(?! paper)|LRU|hash ?maps?|linked lists?|algorithms?|data structures?)\b/gi;

async function get(request: APIRequestContext, path: string) {
  const response = await request.get(path);
  return { path, status: response.status(), html: await response.text() };
}
async function inGroups<T>(all: string[], size: number, work: (one: string) => Promise<T>): Promise<T[]> {
  const done: T[] = [];
  for (let i = 0; i < all.length; i += size) done.push(...await Promise.all(all.slice(i, i + size).map(work)));
  return done;
}
const locations = async (request: APIRequestContext) => [...(await (await request.get("/sitemap.xml")).text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]!);
const first = (html: string, pattern: RegExp) => pattern.exec(html)?.[1] ?? "";
const structured = (html: string) => [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map((m) => m[1]!);

test("every page of the sitemap is complete, clean and free of dead links", async ({ request }) => {
  const addresses = await locations(request);
  expect(addresses.length).toBeGreaterThan(400);
  const pages = await inGroups(addresses, 16, (address) => get(request, new URL(address).pathname));
  const faults: string[] = [];
  const titles = new Map<string, string>();
  const links = new Map<string, string>();

  for (const [i, { path, status, html }] of pages.entries()) {
    const fault = (what: string) => faults.push(`${path}: ${what}`);
    if (status !== 200) fault(`status ${status}`);
    for (const json of structured(html)) {
      try { JSON.parse(json); } catch { fault("JSON-LD is not valid"); }
    }
    const markup = html.replace(/<!--.*?-->|<script\b.*?<\/script>|<style\b.*?<\/style>/gs, "");
    const headings = markup.match(/<h1[\s>]/g)?.length ?? 0;
    if (headings !== 1) fault(`${headings} h1`);
    const title = first(html, /<title>(.*?)<\/title>/s).trim();
    if (!title || titles.has(title)) fault(`no title of its own: "${title}", also ${titles.get(title)}`);
    titles.set(title, path);
    if (!first(html, /<meta name="description" content="([^"]+)"/)) fault("no description");
    if (first(html, /<link rel="canonical" href="([^"]+)"/) !== addresses[i]) fault("the canonical address is not the address");
    if (/<[^>]*\sstyle=/.test(markup)) fault("a style attribute");
    const words = markup.replace(/<head>.*?<\/head>/s, "").replace(/<[^>]*>/g, " ").match(INSIDE);
    if (words) fault(`words from the engine room: ${words.join(", ")}`);
    for (const [, href] of markup.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) {
      const to = new URL(href!.replace(/&amp;/g, "&"), HOST + path);
      if (to.origin === HOST) links.set(to.pathname, path);
    }
  }

  const known = new Set(pages.map((p) => p.path));
  const others = [...links.keys()].filter((path) => !known.has(path));
  for (const { path, status } of await inGroups(others, 16, (path) => get(request, path))) {
    if (status !== 200) faults.push(`${links.get(path)}: links to ${path}, which answers ${status}`);
  }
  expect(faults).toEqual([]);
});

test("the structured data of a product names it and makes no offer to sell", async ({ request }) => {
  const { html } = await get(request, `/p/${chair.slug}`);
  const data = structured(html).join();
  expect(data).toContain(`"name":"${chair.name}"`);
  expect(data).not.toContain('"offers"');
});

test("an address that does not exist answers 404 and offers a way out", async ({ page, trouble }) => {
  trouble.allow(/status (of )?404/i, /404 .*no-such-page/);
  const response = await page.goto("/no-such-page");
  expect(response!.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page is not here");
  await expect(page.getByRole("link", { name: "Go to the home page" })).toBeVisible();
  await page.getByRole("link", { name: "Browse all products" }).click();
  await expect(page).toHaveURL("/search");
});

test("old and untidy addresses move to the right page", async ({ request }) => {
  for (const [from, to] of [["/help/", "/help"], ["/desk", "/manager"]] as const) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status(), from).toBe(308);
    expect(response.headers()["location"], from).toBe(to);
  }
});

test("each answer carries the security headers", async ({ request }) => {
  const rules = hosting.headers.find((h) => h.source === "/(.*)")!.headers;
  expect(rules.map((r) => r.key)).toContain("Content-Security-Policy");
  for (const path of ["/", `/p/${chair.slug}`, "/no-such-page"]) {
    const headers = (await request.get(path)).headers();
    for (const { key, value } of rules) expect(headers[key.toLowerCase()], `${key} on ${path}`).toBe(value);
  }
});

test("robots.txt and llms.txt tell programs where to look", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("User-agent: *\nAllow: /");
  expect(robots).toContain(`Sitemap: ${HOST}/sitemap.xml`);
  const llms = await request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  expect(await llms.text()).toMatch(/^# Yardstick\n[\s\S]*\]\(https:\/\/yardstick-store\.vercel\.app\/search\)/);
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("the home page and a product page show their text and photos", async ({ page, trouble }) => {
    // Without scripts the browser does not load the script files that the page names ahead of time.
    trouble.allow(/\/assets\/[\w-]+\.js csp$/);
    const loaded = (img: ReturnType<typeof page.locator>) => expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Will it fit?" })).toBeVisible();
    await loaded(page.locator("main img").first());

    await page.goto(`/p/${chair.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(chair.name);
    await expect(page.getByText(`$${chair.price / 100}.00`).first()).toBeVisible();
    await expect(page.getByRole("region", { name: "Measures" })).toContainText(`${chair.size.w} cm`);
    await loaded(page.getByRole("img", { name: `${chair.name} in peacock blue`, exact: true }));
  });
});
