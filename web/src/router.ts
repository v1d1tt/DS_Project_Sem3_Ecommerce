import { createRouter, type RouteLocationNormalized, type RouteRecordRaw, type RouterHistory } from "vue-router";
import { NotFound, type Head, type Loader } from "./shop/page";
import type { Card, Listing, Query, Related, Space } from "./engine/types";
import type { ProductDetail } from "./shop/product";
import { category, department, store } from "./shop/catalogue";
import { readQuery } from "./shop/query";
import { productHead } from "./shop/product";

export interface ListingPage { query: Query; listing: Listing; place: { department?: string; category?: string } }
export interface ProductPage { card: Card; detail: ProductDetail; related: Related }
export interface HomePage { popular: Card[]; deals: Card[]; fresh: Card[]; fit: { space: Space; total: number; cards: Card[] } }

const simple = (title: string, description: string, noindex = false) => (): Head => ({ title, description, noindex });

/** Loader for every page with filters. `place` is the part of the search that the address path fixes. */
const listing = (place: (route: RouteLocationNormalized) => ListingPage["place"], fixed?: (q: Query) => void): Loader<ListingPage> => async (route, tools) => {
  const at = place(route);
  const query = readQuery(route.query, at);
  fixed?.(query);
  return { query, place: at, listing: await (await tools.engine()).browse(query) };
};

const inDepartment = (route: RouteLocationNormalized): ListingPage["place"] => {
  const id = String(route.params.department);
  if (!department(id)) throw new NotFound();
  const sub = route.params.category ? String(route.params.category) : undefined;
  if (sub && category(sub)?.department.id !== id) throw new NotFound();
  return sub ? { department: id, category: sub } : { department: id };
};

export const routes: RouteRecordRaw[] = [
  {
    path: "/", name: "home", component: () => import("./pages/HomePage.vue"),
    meta: {
      load: async (_route, { engine }): Promise<HomePage> => {
        const e = await engine();
        const find = (change: (q: Query) => void) => { const q = readQuery({}); change(q); return e.browse(q); };
        const space: Space = { w: 1800, d: 500, h: 1900 };
        const [popular, deals, fresh, fits] = await Promise.all([
          e.popular(null, null, 12),
          find((q) => { q.filters.sale = true; q.sort = "popular"; }),
          find((q) => { q.sort = "newest"; }),
          find((q) => { q.filters.fits = space; q.sort = "large-first"; }),
        ]);
        return { popular, deals: deals.cards.slice(0, 12), fresh: fresh.cards.slice(0, 12), fit: { space, total: fits.total, cards: fits.cards } };
      },
      head: () => ({ title: `${store.name}: ${store.tagline.toLowerCase()}`, description: store.description }),
    },
  },
  {
    path: "/d/:department", name: "department", component: () => import("./pages/ListingPage.vue"),
    meta: {
      load: listing(inDepartment),
      head: (_: never, r: RouteLocationNormalized) => { const d = department(String(r.params.department))!; return { title: `${d.name} | ${store.name}`, description: d.line }; },
    },
  },
  {
    path: "/d/:department/:category", name: "category", component: () => import("./pages/ListingPage.vue"),
    meta: {
      load: listing(inDepartment),
      head: (_: never, r: RouteLocationNormalized) => { const c = category(String(r.params.category))!; return { title: `${c.category.name} | ${store.name}`, description: `${c.category.name} at true size, with width, depth and height for each one. ${c.department.line}` }; },
    },
  },
  {
    path: "/search", name: "search", component: () => import("./pages/ListingPage.vue"),
    meta: { load: listing(() => ({})), head: (d: never) => { const text = (d as ListingPage | null)?.query.text; return { title: text ? `${text} | ${store.name}` : `All products | ${store.name}`, description: "Search all products by name, colour, price or size.", noindex: Boolean(text) }; } },
  },
  {
    path: "/deals", name: "deals", component: () => import("./pages/ListingPage.vue"),
    meta: { load: listing(() => ({}), (q) => { q.filters.sale = true; }), head: simple(`Deals | ${store.name}`, "Every product with a lower price today, in one list.") },
  },
  {
    path: "/new", name: "new", component: () => import("./pages/ListingPage.vue"),
    meta: { load: listing(() => ({}), (q) => { q.filters.is_new = true; if (q.sort === "best") q.sort = "newest"; }), head: simple(`New in | ${store.name}`, "The newest products in the shop.") },
  },
  {
    path: "/p/:slug", name: "product", component: () => import("./pages/ProductPage.vue"),
    meta: {
      load: async (route, { engine, json }): Promise<ProductPage> => {
        const slug = String(route.params.slug);
        if (!/^[a-z0-9-]+$/.test(slug)) throw new NotFound();
        const detail = await json<ProductDetail>(`/data/p/${slug}.json`);
        const e = await engine();
        const [cards, related] = await Promise.all([e.cards([detail.item]), e.related(detail.item)]);
        return { card: cards[0]!, detail, related };
      },
      head: (d: never) => productHead(d as ProductPage),
    },
  },
  { path: "/fit", name: "fit", component: () => import("./pages/FitPage.vue"), meta: { load: listing(() => ({})), head: simple(`Will it fit? | ${store.name}`, "Type the width, depth and height of your space and see what fits in it.") } },
  { path: "/cart", name: "cart", component: () => import("./pages/CartPage.vue"), meta: { head: simple(`Cart | ${store.name}`, "Your cart.", true) } },
  { path: "/checkout", name: "checkout", component: () => import("./pages/CheckoutPage.vue"), meta: { head: simple(`Checkout | ${store.name}`, "Address, delivery and order.", true) } },
  { path: "/orders", name: "orders", component: () => import("./pages/OrdersPage.vue"), meta: { head: simple(`Your orders | ${store.name}`, "Track, cancel, return or repeat an order.", true) } },
  { path: "/orders/:number", name: "order", component: () => import("./pages/OrderPage.vue"), meta: { head: (_: never, r: RouteLocationNormalized) => ({ title: `Order ${String(r.params.number)} | ${store.name}`, description: "One order and where it is.", noindex: true }) } },
  { path: "/saved", name: "saved", component: () => import("./pages/SavedPage.vue"), meta: { head: simple(`Saved items | ${store.name}`, "Things you saved.", true) } },
  { path: "/compare", name: "compare", component: () => import("./pages/ComparePage.vue"), meta: { head: simple(`Compare | ${store.name}`, "Up to four products next to each other, at one scale.", true) } },
  { path: "/account", name: "account", component: () => import("./pages/AccountPage.vue"), meta: { head: simple(`Account | ${store.name}`, "Units, your space, your data.", true) } },
  { path: "/manager", name: "manager", component: () => import("./pages/ManagerPage.vue"), meta: { head: simple(`Store manager | ${store.name}`, "Orders to pack, stock and sales of the demo store.", true) } },
  { path: "/help", name: "help", component: () => import("./pages/HelpPage.vue"), meta: { head: simple(`Help | ${store.name}`, "Delivery, returns, shoe sizes and answers.") } },
  { path: "/measure", name: "measure", component: () => import("./pages/MeasurePage.vue"), meta: { head: simple(`How we measure | ${store.name}`, "Three measures, one scale, ten colours.") } },
  { path: "/credits", name: "credits", component: () => import("./pages/CreditsPage.vue"), meta: { head: simple(`Credits | ${store.name}`, "Who made the photos, the 3D models and the data.") } },
  { path: "/terms", name: "terms", component: () => import("./pages/TermsPage.vue"), meta: { head: simple(`Terms | ${store.name}`, "What this demonstration store is, and what it is not.") } },
  { path: "/privacy", name: "privacy", component: () => import("./pages/PrivacyPage.vue"), meta: { head: simple(`Privacy | ${store.name}`, "What the browser keeps and what we get: nothing leaves your device.") } },
  { path: "/404", name: "missing", component: () => import("./pages/MissingPage.vue"), meta: { head: simple(`Page not found | ${store.name}`, "This address leads nowhere.", true) } },
  { path: "/:rest(.*)*", name: "nowhere", component: () => import("./pages/MissingPage.vue"), meta: { head: simple(`Page not found | ${store.name}`, "This address leads nowhere.", true) } },
];

export const makeRouter = (history: RouterHistory) => createRouter({
  history,
  routes,
  scrollBehavior: (to, from, saved) => saved ?? (to.hash ? { el: to.hash, top: 16 } : to.path === from.path ? undefined : { top: 0 }),
});
