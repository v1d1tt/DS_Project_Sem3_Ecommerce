import { beforeEach, describe, expect, it } from "vitest";
import type { RouteLocationNormalized } from "vue-router";
import { store } from "./catalogue";
import { headHtml, headOf, safeJson, setHead } from "./head";

const attack = `Say "no" </title><script>alert(1)</script> & <b>`;
const parse = (html: string) => new DOMParser().parseFromString(`<head>${html}</head>`, "text/html");
const content = (doc: Document, selector: string) => doc.querySelector(selector)?.getAttribute("content");

describe("head tags", () => {
  const doc = parse(headHtml({ title: attack, description: attack, image: `x.jpg"><script>`, ld: [{ name: attack }] }, "/d/furniture/"));

  it("keeps the title and the description as text", () => {
    expect([...doc.querySelectorAll("title")].map((t) => t.textContent)).toEqual([attack]);
    for (const name of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[property="og:title"]']) expect(content(doc, name)).toBe(attack);
    expect(content(doc, 'meta[property="og:image"]')).toBe(`x.jpg"><script>`);
  });
  it("has no script but the structured data, which reads back as it was", () => {
    const scripts = [...doc.querySelectorAll("script")];
    expect(scripts.map((s) => s.type)).toEqual(["application/ld+json"]);
    expect(JSON.parse(scripts[0]!.textContent!)).toEqual({ name: attack });
    expect(safeJson("</script><!--")).not.toContain("<");
  });
  it("gives the canonical address without a slash at the end", () => {
    const canonical = (path: string) => parse(headHtml({ title: "t", description: "d" }, path)).querySelector('link[rel="canonical"]')!.getAttribute("href");
    expect([canonical("/"), canonical("/d/furniture/"), canonical("/help")]).toEqual([`${store.url}/`, `${store.url}/d/furniture`, `${store.url}/help`]);
  });
  it("asks search engines to stay away only for pages marked noindex", () => {
    const robots = (noindex: boolean) => content(parse(headHtml({ title: "t", description: "d", noindex }, "/cart")), 'meta[name="robots"]');
    expect([robots(true), robots(false)]).toEqual(["noindex", undefined]);
  });
});

describe("the head in the browser", () => {
  beforeEach(() => { document.head.innerHTML = `<meta name="description" content="" /><link rel="canonical" href="" />`; });
  it("changes the title, the description and the canonical address", () => {
    setHead({ title: attack, description: attack }, "/help");
    expect(document.title).toBe(attack.trim());
    expect(content(document, 'meta[name="description"]')).toBe(attack);
    expect(document.querySelector('link[rel="canonical"]')!.getAttribute("href")).toBe(`${store.url}/help`);
  });
  it("uses the store name for a route with no head", () =>
    expect(headOf({ meta: {} } as RouteLocationNormalized, null)).toEqual({ title: store.name, description: store.description }));
});
