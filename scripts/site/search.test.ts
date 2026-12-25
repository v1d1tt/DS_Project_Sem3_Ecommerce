import { readFileSync } from "node:fs";
import { createMemoryHistory, type LocationQuery } from "vue-router";
import { beforeAll, describe, expect, it } from "vitest";
import { makeRouter } from "../../web/src/router";
import { departments, store } from "../../web/src/shop/catalogue";
import { money, rich, sizeText } from "../../web/src/shop/format";
import { readQuery, SORTS } from "../../web/src/shop/query";
import { searchFiles } from "./search.ts";

const router = makeRouter(createMemoryHistory());
const noindex = (path: string) => {
  const route = router.resolve(path);
  return route.meta.head!(null as never, route as never).noindex ?? false;
};
const open = ["/", "/deals", "/search", "/help", "/d/furniture"];

let products: Parameters<typeof searchFiles>[1];
let files: Record<string, string>;
beforeAll(() => {
  products = (JSON.parse(readFileSync("web/src/generated/catalog.json", "utf8")) as { products: typeof products }).products;
  files = searchFiles({ departments, store, money, rich, sizeText } as unknown as Parameters<typeof searchFiles>[0], products, open);
});

describe("the sitemap", () => {
  it("is valid XML with one full address for each open page", () => {
    const xml = new DOMParser().parseFromString(files["sitemap.xml"]!, "application/xml");
    expect(xml.querySelector("parsererror")).toBeNull();
    expect([...xml.querySelectorAll("loc")].map((l) => l.textContent)).toEqual(open.map((p) => store.url + p));
    expect(files["robots.txt"]).toContain(`\nSitemap: ${store.url}/sitemap.xml\n`);
  });
  it("gets no page with visitor data, because those pages say noindex", () => {
    expect(["/cart", "/checkout", "/orders", "/orders/Y-10482", "/saved", "/compare", "/sign-in", "/account", "/manager", "/404"].filter((p) => !noindex(p))).toEqual([]);
    expect(["/", "/deals", "/new", "/search", "/fit", "/help", "/measure", "/credits", "/terms", "/privacy"].filter(noindex)).toEqual([]);
  });
});

describe("the text files for assistants", () => {
  it("have no broken link and no missing value", () => {
    for (const name of ["llms.txt", "llms-full.txt"]) {
      const text = files[name]!;
      expect(text, name).not.toMatch(/undefined|NaN|\[object|\{\d/);
      expect(text.match(/\[[^\]\n]+\]\(https:\/\/[^\s)]+\)/g), name).toHaveLength(text.split("](").length - 1);
    }
  });
  it("give each product one full line", () => {
    const lines = files["llms-full.txt"]!.split("\n").filter((l) => l.startsWith("- "));
    expect(lines).toHaveLength(products.length);
    expect(lines.filter((l) => !/^- \[[^\]]+\]\(\S+\/p\/[a-z0-9-]+\): \$[\d,.]+, W .+ cm\. .+ Material: .+\. Colours: .+\.$/.test(l))).toEqual([]);
  });
  it("name only filters that the address reader knows", () => {
    const section = files["llms.txt"]!.split("## Filters in the address")[1]!.split("\n## ")[0]!;
    const quoted = [...section.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
    const examples = quoted.filter((q) => q.includes("="));
    expect(examples.length).toBeGreaterThan(5);
    for (const example of examples) expect(readQuery(Object.fromEntries([example.split("=")]) as LocationQuery), example).not.toEqual(readQuery({}));
    const sorts = quoted.slice(quoted.indexOf("sort") + 1);
    expect(sorts).toEqual(SORTS.map((s) => s.id).filter((id) => id !== "best"));
  });
});
