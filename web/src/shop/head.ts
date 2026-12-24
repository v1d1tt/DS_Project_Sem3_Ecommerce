// Title, description and structured data of the page. In the browser this file changes the
// document; the prerender script writes the same tags into the HTML.
import type { RouteLocationNormalized } from "vue-router";
import { store } from "./catalogue";
import type { Head } from "./page";

export const headOf = (route: RouteLocationNormalized, data: unknown): Head =>
  route.meta.head?.(data as never, route) ?? { title: store.name, description: store.description };

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** JSON inside a script tag must not hold a closing tag. */
export const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

export function headHtml(head: Head, path: string): string {
  const url = store.url + (path === "/" ? "/" : path.replace(/\/$/, ""));
  const tags = [
    `<title>${escape(head.title)}</title>`,
    `<meta name="description" content="${escape(head.description)}" />`,
    `<link rel="canonical" href="${escape(url)}" />`,
    `<meta property="og:title" content="${escape(head.title)}" />`,
    `<meta property="og:description" content="${escape(head.description)}" />`,
    `<meta property="og:url" content="${escape(url)}" />`,
    `<meta property="og:site_name" content="${escape(store.name)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:image" content="${escape(head.image ?? `${store.url}/share.jpg`)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ];
  if (head.first) tags.push(`<link rel="preload" as="image" type="image/avif" fetchpriority="high" href="${head.first}" />`);
  if (head.noindex) tags.push(`<meta name="robots" content="noindex" />`);
  for (const block of head.ld ?? []) tags.push(`<script type="application/ld+json">${safeJson(block)}</script>`);
  return tags.join("\n    ");
}

export function setHead(head: Head, path: string) {
  document.title = head.title;
  document.querySelector('meta[name="description"]')?.setAttribute("content", head.description);
  document.querySelector('link[rel="canonical"]')?.setAttribute("href", store.url + path);
}
