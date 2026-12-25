// npm run build: writes the whole site as files into dist/.
//   1. the catalogue files
//   2. two Vite builds: the scripts for the browser, and the same pages for Node
//   3. one finished HTML file for each address, with its data in it, so a page needs no script to show
//   4. a picture of each product for links, and the files for search engines and assistants
import { mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build, type Manifest } from "vite";
import { buildCatalog } from "../catalog/build.ts";
import { Engine, initSync } from "../../web/src/engine/pkg/engine.js";
import type { EngineApi } from "../../web/src/engine/api.ts";
import type { Photo } from "../../web/src/engine/types.ts";
import { searchFiles } from "./search.ts";
import { shareImages } from "./share.ts";

const OUT = "dist";
const NODE = ".cache/site";
const started = performance.now();
const lap = () => `${((performance.now() - started) / 1000).toFixed(1)} s`;

const problems = buildCatalog({ quiet: true });
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }

await build({ logLevel: "warn", build: { manifest: true } });
await build({ logLevel: "warn", build: { ssr: "src/prerender.ts", outDir: `../${NODE}`, copyPublicDir: false } });
console.log(`scripts ok, ${lap()}`);

const page = (await import(pathToFileURL(resolve(NODE, "prerender.js")).href)) as typeof import("../../web/src/prerender.ts");
const text = (path: string) => readFileSync(path, "utf8");
initSync({ module: readFileSync("web/src/engine/pkg/engine_bg.wasm") });
const catalog = text("web/src/generated/catalog.json");
const engine = page.inPromises(new Engine(catalog) as unknown as EngineApi);
const tools = { engine: async () => engine, json: async <T>(path: string) => JSON.parse(text(join(OUT, path))) as T };

// Which files a page needs, so that the browser asks for all of them at once.
const manifest = JSON.parse(text(join(OUT, ".vite/manifest.json"))) as Manifest;
rmSync(join(OUT, ".vite"), { recursive: true });
function filesOf(names: string[], js = new Set<string>(), css = new Set<string>()) {
  for (const name of names) {
    const chunk = manifest[name];
    if (!chunk || js.has(chunk.file)) continue;
    js.add(chunk.file);
    chunk.css?.forEach((file) => css.add(file));
    filesOf(chunk.imports ?? [], js, css);
  }
  return { js, css };
}
const base = filesOf(["index.html"]);
const font = Object.values(manifest).flatMap((c) => c.assets ?? []).find((f) => f.endsWith(".woff2"))!;
const worker = readdirSync(join(OUT, "assets")).find((f) => /^worker-.*\.js$/.test(f))!;
const linksOf = (parts: string[], early: string | null) => {
  const { js, css } = filesOf(parts.filter((p) => manifest[p]?.isDynamicEntry));
  return [
    ...(early === null ? [] : [`<script src="/early.js" data-engine="/assets/${worker}"${early}></script>`]),
    `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${font}">`,
    ...[...css].filter((f) => !base.css.has(f)).map((f) => `<link rel="stylesheet" crossorigin href="/${f}">`),
    ...[...js].filter((f) => !base.js.has(f)).map((f) => `<link rel="modulepreload" crossorigin href="/${f}">`),
  ].join("\n    ");
};

const template = text(join(OUT, "index.html"));
const fill = (head: string, links: string, html: string, data: string) =>
  template.replace(/<!--head-->[\s\S]*<!--\/head-->/, () => head).replace("</head>", () => `  ${links}\n  </head>`).replace("<!--app-->", () => html).replace("<!--data-->", () => data);
const write = (path: string, content: string) => { mkdirSync(dirname(join(OUT, path)), { recursive: true }); writeFileSync(join(OUT, path), content); };

const products = (JSON.parse(catalog) as { products: (Parameters<typeof searchFiles>[1][number] & { colours: { photo: Photo }[] })[] }).products;
const addresses = [
  "/", "/deals", "/new", "/search", "/fit",
  ...page.departments.flatMap((d) => [`/d/${d.id}`, ...d.categories.map((c) => `/d/${d.id}/${c.id}`)]),
  ...products.map((p) => `/p/${p.slug}`),
  "/help", "/measure", "/credits", "/terms", "/privacy",
  "/cart", "/checkout", "/orders", "/saved", "/compare", "/sign-in", "/account", "/manager", "/404",
];
const open: string[] = [];
let bytes = 0;
for (const path of addresses) {
  const { html, head, data, parts, noindex, early } = await page.render(path, tools);
  const file = fill(head, linksOf(parts, early), html, `<script type="application/json" id="page">${data}</script>`);
  bytes += file.length;
  write(path === "/" ? "index.html" : `${path.slice(1)}.html`, file);
  if (!noindex) open.push(path);
}
// Pages about one order have no ready-made HTML: their number is known only to the visitor's browser.
write("shell.html", fill(`<title>${page.store.name}</title>\n    <meta name="robots" content="noindex" />`, linksOf(["pages/OrderPage.vue"], " data-shop"), "", ""));
console.log(`${addresses.length} pages ok, ${Math.round(bytes / 1024 / addresses.length)} KB each, ${lap()}`);

for (const [name, content] of Object.entries(searchFiles(page, products, open))) write(name, content);
await shareImages(products.map((p) => ({ slug: p.slug, photo: p.colours[0]!.photo, rod: page.classOf(page.longest(p.size)) })), join(OUT, "share"));
console.log(`pictures and search files ok, ${lap()}`);
