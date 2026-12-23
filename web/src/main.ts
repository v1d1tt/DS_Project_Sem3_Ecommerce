// Start in the browser. The HTML is already on screen; this file makes it work.
import { createApp, createSSRApp, nextTick } from "vue";
import { createWebHistory } from "vue-router";
import App from "./App.vue";
import { makeRouter } from "./router";
import { headOf, setHead } from "./shop/head";
import { NotFound, pageData, pagePath, setPage, waiting, type Tools } from "./shop/page";
import { readPrefs } from "./shop/prefs";
import { engine } from "./shop/store";
import { say } from "./shop/say";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";

const block = document.getElementById("page");
const first = block ? (JSON.parse(block.textContent!) as { path: string; data: unknown }) : null;
const tools: Tools = {
  engine,
  json: async <T>(path: string) => {
    const reply = await fetch(path);
    if (reply.status === 404 || !reply.headers.get("content-type")?.includes("json")) throw new NotFound();
    if (!reply.ok) throw new Error("The page did not load. Check your connection and try again.");
    return (await reply.json()) as T;
  },
};

const router = makeRouter(createWebHistory());
const app = (first ? createSSRApp : createApp)(App);
app.use(router);
if (first) setPage(first.path, first.data);

/** The ready-made HTML of a list page knows nothing about filters in the address. */
const trim = (path: string) => path.replace(/\/$/, "") || "/";
let started = false;
let finish: (() => void) | undefined;

router.beforeResolve(async (to, from) => {
  if (!started && first && trim(to.path) === first.path) return true; // the data is in the HTML
  const slow = setTimeout(() => { waiting.value = true; }, 120);
  try {
    const data = (await to.meta.load?.(to, tools)) ?? null;
    if (started && to.path !== from.path && "startViewTransition" in document && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await new Promise<void>((ready) => {
        document.startViewTransition(() => { ready(); return new Promise<void>((done) => { finish = done; }); });
      });
    }
    setPage(trim(to.path), data);
    return true;
  } catch (error) {
    if (error instanceof NotFound) return { name: "nowhere", params: { rest: to.path.slice(1).split("/") }, query: to.query, hash: to.hash, replace: true };
    if (started) { say((error as Error).message, undefined, "bad"); return false; }
    throw error;
  } finally {
    clearTimeout(slow);
    waiting.value = false;
  }
});

router.afterEach(async (to, from, failure) => {
  if (failure) { finish?.(); return; }
  setHead(headOf(to, pageData()), trim(to.path));
  await nextTick();
  finish?.();
  finish = undefined;
  // Tell people with a screen reader that the page changed, and start the keyboard at its top.
  if (started && to.path !== from.path && !to.hash) document.getElementById("main")?.focus({ preventScroll: true });
});

await router.isReady().catch(() => undefined);
app.mount("#app");
started = true;
readPrefs();
// The ready-made HTML scrolls to a part of the page by itself. A page that starts empty has to do it now.
if (!first && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();

// Filters in the address of a list page: load the list again, now with them.
const now = router.currentRoute.value;
if (first && pagePath() === trim(now.path) && Object.keys(now.query).length && now.meta.load) {
  void now.meta.load(now, tools).then((data) => { setPage(trim(now.path), data); setHead(headOf(now, data), trim(now.path)); });
}

// The engine loads after the first paint, when the browser has time.
const soon = "requestIdleCallback" in window ? (f: () => void) => requestIdleCallback(f, { timeout: 1500 }) : (f: () => void) => setTimeout(f, 300);
soon(() => void engine().catch((error: unknown) => say((error as Error).message, undefined, "bad")));
