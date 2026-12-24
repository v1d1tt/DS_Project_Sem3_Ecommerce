// The visitor's shop: cart, saved items, orders. The engine keeps it; this file starts the
// engine, saves its state in the browser and keeps open tabs the same.
import { computed, shallowRef } from "vue";
import { get, set } from "idb-keyval";
import type { Engine } from "../engine/api";
import type { Event, Shop } from "../engine/types";
import { createClient, type Port } from "../engine/client";

const KEY = "yardstick:shop";
interface Saved { rev: string; text: string }

/** Null until the engine has read the saved state. Pages show a waiting state for that short time. */
export const shop = shallowRef<Shop | null>(null);
export const cartCount = computed(() => shop.value?.cart.count ?? 0);
export const savedItems = computed(() => new Set(shop.value?.saved.map((c) => c.item)));
export const compareItems = computed(() => new Set(shop.value?.compare.map((c) => c.item)));
/** What the engine said when it read the saved state, for example that a product is no longer sold. */
export const news = shallowRef<string[]>([]);

let started: Promise<Engine> | undefined;
/** The saved state that the engine knows, by its revision. */
let rev = "";
/** False when the browser does not give its storage. Then nothing is written over what may be there. */
let readable = true;
let channel: BroadcastChannel | undefined;

/** Starts the engine once. Every later call gets the same one. After a start that failed, the next call tries again. */
export function engine(): Promise<Engine> {
  return (started ??= start());
}

async function start(): Promise<Engine> {
  // See web/public/early.js.
  const page = window as { earlyEngine?: Worker };
  const worker = page.earlyEngine ?? new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" });
  page.earlyEngine = undefined;
  try {
    const client = createClient(worker as unknown as Port);
    channel = "BroadcastChannel" in window ? new BroadcastChannel(KEY) : undefined;
    // Without an answer this tab keeps what it shows. The next change reads the saved state again.
    channel?.addEventListener("message", () => void alone(() => refresh(client)).catch(() => undefined));
    await alone(() => refresh(client));
    shop.value ??= await client.shop();
    news.value = shop.value.notices;
    return client;
  } catch (error) {
    worker.terminate();
    channel?.close();
    started = undefined;
    throw error;
  }
}

/** One change at a time, over all tabs. */
const alone = <T>(work: () => Promise<T>): Promise<T> => ("locks" in navigator ? navigator.locks.request(KEY, () => work()) : work()) as Promise<T>;

/** Reads what another tab saved or deleted, if it did. */
async function refresh(client: Engine) {
  let saved: Saved | undefined;
  try {
    saved = await get<Saved>(KEY);
    readable = true;
  } catch {
    readable = false;
    return;
  }
  if ((saved?.rev ?? "") === rev) return;
  shop.value = await client.load(saved?.text ?? "");
  rev = saved?.rev ?? "";
}

/** Changes the shop. It throws an EngineError with a sentence for the shopper when the change is not possible. */
export async function apply(event: Event): Promise<Shop> {
  const client = await engine();
  return alone(async () => {
    await refresh(client);
    const next = await client.apply(event);
    shop.value = next;
    if (!readable) return next;
    const saved: Saved = { rev: crypto.randomUUID(), text: await client.save() };
    try {
      await set(KEY, saved);
      rev = saved.rev;
      channel?.postMessage(rev);
    } catch {
      // The storage is full or closed. The engine keeps the change until the tab closes.
    }
    return next;
  });
}

/** Forgets everything the browser holds about this visitor. */
export async function forgetAll() {
  const { clear } = await import("idb-keyval");
  await alone(clear);
  localStorage.clear();
  channel?.postMessage("forget");
  location.assign("/");
}
