// What the store manager shows: orders, stock and sales. It is read again after each change of the shop.
import { onMounted, shallowRef, watch } from "vue";
import type { Desk, Order } from "../engine/types";
import { engine, shop } from "../shop/store";

export const desk = shallowRef<Desk | null>(null);
export async function readDesk() { desk.value = await (await engine()).desk(Date.now()); }

/** Keeps the desk up to date while a part of the manager is on the screen. */
export function useDesk() {
  watch(shop, () => { if (desk.value) void readDesk(); });
  onMounted(() => void readDesk());
  return desk;
}

export interface Pile { name: string; orders: Order[]; empty: string }
/** The orders in piles, in the way they go through the store. */
export function piles(d: Desk): Pile[] {
  return [
    { name: "To pack", orders: d.queue.filter((o) => o.step === "placed"), empty: "Everything is packed." },
    { name: "To send", orders: d.queue.filter((o) => o.step === "packed"), empty: "Nothing waits for the van." },
    { name: "On the way", orders: d.moving.filter((o) => o.step !== "return-asked"), empty: "" },
    { name: "Coming back", orders: d.moving.filter((o) => o.step === "return-asked"), empty: "" },
  ].filter((p) => p.orders.length || p.empty);
}
