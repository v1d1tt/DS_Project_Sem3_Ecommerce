// Start in the browser. The HTML is already on screen; this file makes it work.
import { createApp, createSSRApp, nextTick } from "vue";
import { createWebHistory } from "vue-router";
import App from "./App.vue";
import { makeRouter } from "./router";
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
const tools: Tools = {
  engine,
  json: async <T>(path: string) => {
    const reply = await fetch(path);
    if (reply.status === 404 || !reply.headers.get("content-type")?.includes("json")) throw new NotFound();
    if (!reply.ok) throw new Error("The page did not load. Check your connection and try again.");
    return (await reply.json()) as T;
  },
};

const app = (first ? createSSRApp : createApp)(App);
app.use(router);
if (first) setPage(first.path, first.data);

const trim = (path: string) => path.replace(/\/$/, "") || "/";
let started = false;
let finish: (() => void) | undefined;

router.beforeResolve(async (to, from) => {
  // The data is in the HTML. The host sends the 404 page for every address that it does not know.
  if (!started && first && (trim(to.path) === first.path || (first.path === "/404" && to.name === "nowhere"))) return true;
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
    broken.value = (error as Error).message;
    return false;
  } finally {
    clearTimeout(slow);
    waiting.value = false;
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
});

// A part of the site that does not load any more: there is a newer version. Open the page anew.
router.onError((_error, to) => { if (started) location.assign(to.fullPath); });

await router.isReady().catch(() => undefined);
app.mount("#app");
document.documentElement.classList.remove("asks");
started = true;
readPrefs();
// The ready-made HTML scrolls to a part of the page by itself. A page that starts empty has to do it now.
if (!first && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();

// The engine loads after the first paint, when the browser has time.
const soon = "requestIdleCallback" in window ? (f: () => void) => requestIdleCallback(f, { timeout: 1500 }) : (f: () => void) => setTimeout(f, 300);
soon(() => void engine().then(
  // The cart page shows what changed since the last visit in its own place.
  () => { if (location.pathname !== "/cart") for (const text of news.value.slice(0, 2)) say(text); },
  (error: unknown) => { if (!broken.value) say((error as Error).message, undefined, "bad"); },
));
if ("modelContext" in document) soon(() => void import("./shop/assistant").then((a) => a.offerTools()));
