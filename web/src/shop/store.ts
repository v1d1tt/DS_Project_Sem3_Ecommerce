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

let started: Promise<Engine> | undefined;
let rev = "";
let channel: BroadcastChannel | undefined;

/** Starts the engine once. Every later call gets the same one. */
export function engine(): Promise<Engine> {
  return (started ??= (async () => {
    // See web/public/early.js.
    const early = (window as { earlyEngine?: Worker }).earlyEngine;
    const client = createClient((early ?? new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" })) as unknown as Port);
    channel = "BroadcastChannel" in window ? new BroadcastChannel(KEY) : undefined;
    channel?.addEventListener("message", () => void alone(() => refresh(client)));
    await alone(() => refresh(client));
    shop.value ??= await client.shop();
    return client;
  })());
}

/** One change at a time, over all tabs. */
const alone = <T>(work: () => Promise<T>): Promise<T> => ("locks" in navigator ? navigator.locks.request(KEY, work) : work()) as Promise<T>;

/** Reads what another tab saved, if it did. */
async function refresh(client: Engine) {
  const saved = await get<Saved>(KEY).catch(() => undefined);
  if (!saved || saved.rev === rev) return;
  shop.value = await client.load(saved.text);
  rev = saved.rev;
}

/** Changes the shop. It throws an EngineError with a sentence for the shopper when the change is not possible. */
export async function apply(event: Event): Promise<Shop> {
  const client = await engine();
  return alone(async () => {
    await refresh(client);
    const next = await client.apply(event);
    shop.value = next;
    rev = crypto.randomUUID();
    // Private windows can refuse storage. The shop still works until the tab closes.
    await set(KEY, { rev, text: await client.save() } satisfies Saved).catch(() => undefined);
    channel?.postMessage(rev);
    return next;
  });
}

/** Forgets everything the browser holds about this visitor. */
export async function forgetAll() {
  const { clear } = await import("idb-keyval");
  await clear();
  localStorage.clear();
  channel?.postMessage("forget");
  location.assign("/");
}
