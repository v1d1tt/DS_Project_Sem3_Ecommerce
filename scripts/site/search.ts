// The files for search engines and assistants: sitemap.xml, robots.txt, llms.txt (what is where) and
// llms-full.txt (every product in one line).
type Page = typeof import("../../web/src/prerender.ts");
interface Product { item: number; slug: string; name: string; department: string; category: string; price: number; summary: string; materials: string[]; size: { w: number; d: number; h: number; g: number }; colours: { name: string }[] }

export function searchFiles(page: Page, products: Product[], open: string[]): Record<string, string> {
  const { departments, store } = page;
  const all = `${store.url}/search`;
  return {
    "sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${open.map((p) => `  <url><loc>${store.url}${p}</loc></url>`).join("\n")}\n</urlset>\n`,
    "robots.txt": `User-agent: *\nAllow: /\n\nSitemap: ${store.url}/sitemap.xml\n`,
    "llms.txt": `# ${store.name}

> A demo store that shows every product at its true size. It has ${products.length} products in ${departments.length} departments. Nothing is sold or charged, and it never asks for a card number.

Prices are in US dollars. Sizes are width, depth and height. The colour of a product page stands for the longest side: ${store.sizeClasses.length} colours from 'up to 5 cm' to 'over 2 m'.

## Pages

- [All products](${all}): the full list, with filters
- [Will it fit?](${store.url}/fit): the products that fit in a space
- [Deals](${store.url}/deals)
- [New in](${store.url}/new)
- [Help](${store.url}/help): delivery, returns, shoe sizes
- [How we measure](${store.url}/measure)
- [Every product in one line](${store.url}/llms-full.txt): name, price, size, materials, colours

## Departments

${departments.map((d) => `- [${d.name}](${store.url}/d/${d.id}): ${d.count} products. ${d.categories.map((c) => c.name).join(", ")}`).join("\n")}

## Filters in the address

They work on [the full list](${all}) and on each department. A browser with scripts is needed to see the result.

- \`q\`: words, also with limits, for example \`q=black lamp under $60\` or \`q=desk under 120 cm wide\`
- \`price=2000-6000\`: from and to in cents. One side can be empty: \`price=-6000\`
- \`width\`, \`depth\`, \`height\`: from and to in millimetres, for example \`width=-900\`
- \`fits=900x400x2000\`: fits in a space of this width, depth and height in millimetres
- \`colour=green,blue\`, \`stock=1\` (in stock), \`sale=1\` (lower price)
- \`sort\`: \`popular\`, \`price-up\`, \`price-down\`, \`rating\`, \`newest\`, \`small-first\`, \`large-first\`

## Data and tools

- One product as JSON: \`${store.url}/data/p/<product>.json\`, where \`<product>\` is the last part of its address
- In a browser with WebMCP (\`document.modelContext\`) every page has tools to search, read a product, see what fits, read the cart and add to it. No tool places an order: the shopper does that.
`,
    "llms-full.txt": `# ${store.name}: every product\n\n> A demo store. Nothing is sold. Prices in US dollars, sizes as width, depth and height.\n\n${departments.map((d) => d.categories.map((c) => `## ${d.name}, ${c.name}\n\n${products.filter((p) => p.category === c.id).map((p) => `- [${p.name}](${store.url}/p/${p.slug}): ${page.money(p.price)}, ${page.sizeText(p.size)}. ${page.rich(p.summary)} Material: ${p.materials.join(", ")}. Colours: ${p.colours.map((x) => x.name).join(", ")}.`).join("\n")}`).join("\n\n")).join("\n\n")}\n`,
  };
}
