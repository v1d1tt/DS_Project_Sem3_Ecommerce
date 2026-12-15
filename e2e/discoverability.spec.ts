import { readFileSync } from "node:fs";
import { expect, test } from "./fixtures";

const books = JSON.parse(readFileSync("catalog/books.json", "utf8")) as { id: string }[];

test("robots.txt allows crawlers and names the sitemap", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(text).toContain("Allow: /");
  expect(text).toContain("Sitemap: https://trie-and-true.vercel.app/sitemap.xml");
});

test("the sitemap lists the shelf, the Lab and every book in the catalog", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  expect(xml).toContain("<loc>https://trie-and-true.vercel.app/lab</loc>");
  for (const b of books) expect(xml).toContain(`/book/${b.id}</loc>`);
  expect(xml.match(/<loc>/g)).toHaveLength(books.length + 2);
});
