// Start in Node. scripts/site/build.ts calls render() once for each address and saves the HTML.
import { createSSRApp } from "vue";
import { createMemoryHistory } from "vue-router";
import { renderToString } from "vue/server-renderer";
import App from "./App.vue";
import { makeRouter } from "./router";
import { METHODS, type Engine, type EngineApi } from "./engine/api";
import { classOf, departments, store } from "./shop/catalogue";
import { longest, money, rich, sizeText } from "./shop/format";
import { headHtml, headOf, safeJson } from "./shop/head";
import { setPage, type Tools } from "./shop/page";

export { classOf, departments, longest, money, rich, sizeText, store };

/** The engine answers at once in Node. Pages expect a promise, as from the worker in the browser. */
export const inPromises = (engine: EngineApi): Engine =>
  Object.fromEntries(METHODS.map((m) => [m, async (...args: unknown[]) => (engine[m] as (...a: unknown[]) => unknown)(...args)])) as unknown as Engine;

export interface Rendered { html: string; head: string; data: string; /** The source files of the parts on this page. */ parts: string[]; noindex: boolean; /** The attributes of web/public/early.js, for a page that needs it. */ early: string | null }
export async function render(path: string, tools: Tools): Promise<Rendered> {
  const router = makeRouter(createMemoryHistory());
  const app = createSSRApp(App);
  app.use(router);
  await router.push(path);
  const route = router.currentRoute.value;
  const data = (await route.meta.load?.(route, tools)) ?? null;
  setPage(path, data);
  const context: { modules?: Set<string> } = {};
  const html = await renderToString(app, context);
  const head = headOf(route, data);
  return { html, head: headHtml(head, path), data: safeJson({ path, data }), parts: [...(context.modules ?? [])], noindex: head.noindex ?? false, early: route.meta.shop ? " data-shop" : route.meta.asks ? "" : null };
}
