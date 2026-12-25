import { createRouter, type RouteLocationNormalized, type RouteRecordRaw, type RouterHistory } from "vue-router";
import { mixed } from "./home/deals";
import { NotFound, type Head, type Loader } from "./shop/page";
import type { Card, Listing, Query, Related, Space } from "./engine/types";
import type { ProductDetail } from "./shop/product";
import { category, department, lineup, store } from "./shop/catalogue";
import { readQuery, START_SPACE } from "./shop/query";
import { productHead } from "./shop/product";

export interface ListingPage { query: Query; listing: Listing; place: { department?: string; category?: string } }
export interface ProductPage { card: Card; detail: ProductDetail; related: Related }
/** `left` is the space without the things that stand in it already. */
export interface FitPage { space: Space; picked: Card[]; left: Space; query: Query; listing: Listing }
export interface MissingPage { cards: Card[] }
export interface MeasurePage { card: Card; detail: ProductDetail }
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

/** Things that are as wide as the error is high: 404 mm. */
const missing: Loader<MissingPage> = async (_route, { engine }) => {
  const query = readQuery({});
  query.filters.width = { from: 394, to: 414 };
  query.sort = "popular";
  return { cards: (await (await engine()).browse(query)).cards.slice(0, 5) };
};

export const routes: RouteRecordRaw[] = [
  {
    path: "/", name: "home", component: () => import("./pages/HomePage.vue"),
    meta: {
      load: async (_route, { engine }): Promise<HomePage> => {
        const e = await engine();
        const find = (change: (q: Query) => void) => { const q = readQuery({}); change(q); return e.browse(q); };
        const space = START_SPACE;
        const [popular, deals, fresh, fits] = await Promise.all([
          e.popular(null, null, 12),
          find((q) => { q.filters.sale = true; q.sort = "popular"; }),
          find((q) => { q.sort = "newest"; }),
          find((q) => { q.filters.fits = space; q.sort = "large-first"; }),
        ]);
        return { popular, deals: mixed(deals.cards.filter((c) => !lineup.some((l) => l.item === c.item))), fresh: fresh.cards.slice(0, 12), fit: { space, total: fits.total, cards: fits.cards } };
      },
      head: () => ({ title: `${store.name}: ${store.tagline.toLowerCase()}`, description: store.description, first: `${lineup[0]!.photo.src}-s.avif` }),
    },
  },
  {
    path: "/d/:department", name: "department", component: () => import("./pages/ListingPage.vue"),
    meta: {
      asks: true,
      load: listing(inDepartment),
      head: (_: never, r: RouteLocationNormalized) => { const d = department(String(r.params.department))!; return { title: `${d.name} | ${store.name}`, description: d.line }; },
    },
  },
  {
    path: "/d/:department/:category", name: "category", component: () => import("./pages/ListingPage.vue"),
    meta: {
      asks: true,
      load: listing(inDepartment),
      head: (_: never, r: RouteLocationNormalized) => { const c = category(String(r.params.category))!; return { title: `${c.category.name} | ${store.name}`, description: `${c.category.name} at true size, with width, depth and height for each one. ${c.department.line}` }; },
    },
  },
  {
    path: "/search", name: "search", component: () => import("./pages/ListingPage.vue"),
    meta: { asks: true, load: listing(() => ({})), head: (d: never) => { const text = (d as ListingPage | null)?.query.text; return { title: text ? `${text} | ${store.name}` : `All products | ${store.name}`, description: "Search 330 products by name, colour, price or size. Each one shows its true width, depth and height.", noindex: Boolean(text) }; } },
  },
  {
    path: "/deals", name: "deals", component: () => import("./pages/ListingPage.vue"),
    meta: { asks: true, load: listing(() => ({}), (q) => { q.filters.sale = true; }), head: simple(`Deals | ${store.name}`, "Everything on sale today, with the old price, the new price and the true size of each product.") },
  },
  {
    path: "/new", name: "new", component: () => import("./pages/ListingPage.vue"),
    meta: { asks: true, load: listing(() => ({}), (q) => { q.filters.is_new = true; if (q.sort === "best") q.sort = "newest"; }), head: simple(`New in | ${store.name}`, "The latest arrivals, newest first, each with its true width, depth and height.") },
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
  {
    path: "/fit", name: "fit", component: () => import("./pages/FitPage.vue"),
    meta: {
      asks: true,
      load: async (route, { engine }): Promise<FitPage> => {
        const e = await engine();
        const query = readQuery(route.query);
        const space = query.filters.fits ?? START_SPACE;
        const items = String(route.query.with ?? "").split(",").filter((x) => /^\d{6}$/.test(x)).map(Number);
        const picked = items.length ? await e.cards(items) : [];
        const left = { ...space, w: space.w === null ? null : Math.max(1, space.w - picked.reduce((sum, c) => sum + c.size.w, 0)) };
        query.filters.fits = left;
        query.sort = "large-first";
        return { space, picked, left, query, listing: await e.browse(query) };
      },
      head: simple(`Will it fit? | ${store.name}`, "Enter the width, depth and height of your space and see everything that fits, drawn to scale."),
    },
  },
  { path: "/cart", name: "cart", component: () => import("./pages/CartPage.vue"), meta: { shop: true, head: simple(`Cart | ${store.name}`, "Your cart.", true) } },
  { path: "/checkout", name: "checkout", component: () => import("./pages/CheckoutPage.vue"), meta: { shop: true, head: simple(`Checkout | ${store.name}`, "Address, delivery and order.", true) } },
  { path: "/orders", name: "orders", component: () => import("./pages/OrdersPage.vue"), meta: { shop: true, head: simple(`Your orders | ${store.name}`, "Track, cancel, return or repeat an order.", true) } },
  { path: "/orders/:number", name: "order", component: () => import("./pages/OrderPage.vue"), meta: { shop: true, head: (_: never, r: RouteLocationNormalized) => ({ title: `Order ${String(r.params.number)} | ${store.name}`, description: "One order and where it is.", noindex: true }) } },
  { path: "/saved", name: "saved", component: () => import("./pages/SavedPage.vue"), meta: { shop: true, head: simple(`Saved items | ${store.name}`, "Things you saved.", true) } },
  { path: "/compare", name: "compare", component: () => import("./pages/ComparePage.vue"), meta: { shop: true, head: simple(`Compare | ${store.name}`, "Up to four products next to each other, at one scale.", true) } },
  { path: "/sign-in", name: "sign-in", component: () => import("./pages/SignInPage.vue"), meta: { shop: true, head: simple(`Sign in | ${store.name}`, "A demo account that stays in your browser.", true) } },
  { path: "/account", name: "account", component: () => import("./pages/AccountPage.vue"), meta: { shop: true, head: simple(`Account | ${store.name}`, "Your orders and lists, units, space and data.", true) } },
  { path: "/manager", name: "manager", component: () => import("./pages/ManagerPage.vue"), meta: { shop: true, head: simple(`Store manager | ${store.name}`, "Orders to pack, stock and sales of the demo store.", true) } },
  { path: "/help", name: "help", component: () => import("./pages/HelpPage.vue"), meta: { head: simple(`Help | ${store.name}`, `Delivery options and prices, returns within ${store.returnsDays} days, shoe size charts, promo codes, and how to measure your space.`) } },
  { path: "/measure", name: "measure", component: () => import("./pages/MeasurePage.vue"), meta: { load: async (_route, { engine, json }): Promise<MeasurePage> => { const detail = await json<ProductDetail>("/data/p/pim-swivel-armchair.json"); return { detail, card: (await (await engine()).cards([detail.item]))[0]! }; }, head: simple(`How we measure | ${store.name}`, "How we measure width, depth and height, what the ten colours mean, and where the numbers come from.") } },
  { path: "/credits", name: "credits", component: () => import("./pages/CreditsPage.vue"), meta: { head: simple(`Credits | ${store.name}`, "Who made the product photos, the 3D models and the data, and the tools and typeface behind the store.") } },
  { path: "/terms", name: "terms", component: () => import("./pages/TermsPage.vue"), meta: { head: simple(`Terms | ${store.name}`, "What this demo store is, and what it is not.") } },
  { path: "/privacy", name: "privacy", component: () => import("./pages/PrivacyPage.vue"), meta: { head: simple(`Privacy | ${store.name}`, "What the browser keeps and what we get: nothing leaves your device.") } },
  ...(import.meta.env.DEV ? [{ path: "/workbench", name: "workbench", component: () => import("./workbench/WorkbenchPage.vue"), meta: { head: simple(`Workbench | ${store.name}`, "Each component of the store in each state.", true) } }] : []),
  { path: "/404", name: "missing", component: () => import("./pages/MissingPage.vue"), meta: { load: missing, head: simple(`Page not found | ${store.name}`, "This address leads nowhere.", true) } },
  { path: "/:rest(.*)*", name: "nowhere", component: () => import("./pages/MissingPage.vue"), meta: { load: missing, head: simple(`Page not found | ${store.name}`, "This address leads nowhere.", true) } },
];

export const makeRouter = (history: RouterHistory) => createRouter({
  history,
  routes,
  scrollBehavior: (to, from, saved) => saved ?? (to.hash ? { el: to.hash, top: 16 } : to.path === from.path ? undefined : { top: 0 }),
});
