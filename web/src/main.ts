// Start in the browser. The HTML is already on screen; this file makes it work.
import { createApp, createSSRApp, nextTick } from "vue";
import { createWebHistory, type RouteLocationNormalized } from "vue-router";
import App from "./App.vue";
import { makeRouter } from "./router";
import { keepFocus } from "./shop/focus";
import { headOf, setHead } from "./shop/head";
import { broken, NotFound, pageData, setPage, waiting, type Tools } from "./shop/page";
import { readPrefs } from "./shop/prefs";
import { engine, news } from "./shop/store";
import { say } from "./shop/say";
import "./styles/fonts.css";
import "./styles/tokens.css";
import "./styles/base.css";

const router = makeRouter(createWebHistory());
// Some pages show something else when the address has a query. The ready-made HTML does not know
// about it, so such a page starts anew.
const asks = location.search !== "" && router.resolve(location.pathname + location.search).meta.asks;
const block = asks ? null : document.getElementById("page");
const first = block ? (JSON.parse(block.textContent!) as { path: string; data: unknown }) : null;
const LOST = "The page didn't load. Check your connection and try again.";
const tools: Tools = {
  engine,
  json: async <T>(path: string) => {
    const reply = await fetch(path);
    if (reply.status === 404) throw new NotFound();
    if (!reply.ok || !reply.headers.get("content-type")?.includes("json")) throw new Error(LOST);
    return (await reply.json()) as T;
  },
};

/**
 * Safari stops the loads of a page when the visitor goes on, and the old page stays on screen until the
 * next one answers. Bad news that comes right then waits, and shows only when the page is still here.
 */
let left = -Infinity;
const leave = () => { left = performance.now(); };
addEventListener("beforeunload", leave);
const staying = () => new Promise<void>((go) => setTimeout(go, performance.now() - left < 1000 ? 10_000 : 0));

const app = (first ? createSSRApp : createApp)(App);
app.use(router);
if (first) setPage(first.path, first.data);

const trim = (path: string) => path.replace(/\/$/, "") || "/";
let started = false;
let finish: (() => void) | undefined;
/** Where the visitor wants to go now. An older page can still load; it must change nothing any more. */
let latest: RouteLocationNormalized | undefined;
router.beforeEach((to) => { latest = to; });

router.beforeResolve(async (to, from) => {
  // The data is in the HTML. The host sends the 404 page for every address that it does not know.
  if (!started && first && (trim(to.path) === first.path || (first.path === "/404" && to.name === "nowhere"))) return true;
  const slow = setTimeout(() => { if (latest === to) waiting.value = true; }, 120);
  try {
    const data = (await to.meta.load?.(to, tools)) ?? null;
    if (latest !== to) return false;
    if (started && to.path !== from.path && "startViewTransition" in document && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      await new Promise<void>((ready) => {
        const change = document.startViewTransition(() => { ready(); return new Promise<void>((done) => { finish = done; }); });
        // The browser skips a transition when the next one starts. That is fine.
        change.ready.catch(() => undefined);
      });
      if (latest !== to) return false;
    }
    setPage(trim(to.path), data);
    return true;
  } catch (error) {
    if (latest !== to) return false;
    if (error instanceof NotFound) return { name: "nowhere", params: { rest: to.path.slice(1).split("/") }, query: to.query, hash: to.hash, replace: true };
    if (started) { say((error as Error).message, undefined, "bad"); return false; }
    await staying();
    broken.value = (error as Error).message;
    return false;
  } finally {
    clearTimeout(slow);
    if (latest === to) waiting.value = false;
  }
});

router.afterEach(async (to, from, failure) => {
  if (failure) { finish?.(); return; }
  broken.value = "";
  setHead(headOf(to, pageData()), trim(to.path));
  await nextTick();
  finish?.();
  finish = undefined;
  // Tell people with a screen reader that the page changed, and start the keyboard at its top.
  if (started && to.path !== from.path && !to.hash) document.getElementById("main")?.focus({ preventScroll: true });
  if (started && to.meta.shop) engine().catch(noEngine);
});

/** Pages that show the visitor's own things are empty without the engine, so they say what is wrong. The others go on. */
async function noEngine(error: unknown) {
  await staying();
  if (router.currentRoute.value.meta.shop) broken.value = (error as Error).message;
  else if (!broken.value) say((error as Error).message, undefined, "bad");
}

// A part of the site that does not load any more: there is a newer version. Open the page anew.
router.onError((_error, to) => { if (started) location.assign(to.fullPath); else broken.value = LOST; });

await router.isReady().catch(() => { broken.value ||= "Part of it is missing. Check your connection and try again."; });
if (broken.value) document.getElementById("app")!.replaceChildren();
app.mount("#app");
document.documentElement.classList.remove("asks");
started = true;
keepFocus(document.getElementById("main")!);
readPrefs();
// The ready-made HTML scrolls to a part of the page by itself. A page that starts empty has to do it now.
if (!first && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();

// The engine loads after the first paint, when the browser has time, or at once when the page needs it.
const soon = "requestIdleCallback" in window ? (f: () => void) => requestIdleCallback(f, { timeout: 1500 }) : (f: () => void) => setTimeout(f, 300);
const start = () => void engine().then(
  // The cart page shows what changed since the last visit in its own place.
  () => { removeEventListener("beforeunload", leave); if (location.pathname !== "/cart") for (const text of news.value.slice(0, 2)) say(text); },
  noEngine,
);
if (router.currentRoute.value.meta.shop) start(); else soon(start);
if ("modelContext" in document) soon(() => void import("./shop/assistant").then((a) => a.offerTools()));
