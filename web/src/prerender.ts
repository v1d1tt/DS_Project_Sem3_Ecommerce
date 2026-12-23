// Start in Node. scripts/prerender.ts calls render() once for each address and saves the HTML.
import { createSSRApp } from "vue";
import { createMemoryHistory } from "vue-router";
import { renderToString } from "vue/server-renderer";
import App from "./App.vue";
import { makeRouter } from "./router";
import { headHtml, headOf, safeJson } from "./shop/head";
import { setPage, type Tools } from "./shop/page";

export async function render(path: string, tools: Tools): Promise<{ html: string; head: string; data: string }> {
  const router = makeRouter(createMemoryHistory());
  const app = createSSRApp(App);
  app.use(router);
  await router.push(path);
  const route = router.currentRoute.value;
  const data = (await route.meta.load?.(route, tools)) ?? null;
  setPage(path, data);
  const html = await renderToString(app);
  return { html, head: headHtml(headOf(route, data), path), data: safeJson({ path, data }) };
}
