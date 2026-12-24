import { beforeEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import type { Event, Shop } from "../engine/types";
import { act, messages } from "./say";

const store = vi.hoisted(() => ({ shop: undefined as unknown as { value: Shop | null }, apply: vi.fn() }));
vi.mock("./store", async () => {
  const { shallowRef } = await import("vue");
  store.shop = shallowRef(null);
  return store;
});
const holds = (undo: string | null, ...skus: string[]) => ({ cart: { undo, promo: null, notices: [], lines: skus.map((sku) => ({ sku, qty: 1 })), later: [] } }) as unknown as Shop;
const change = async (event: Event, next: Shop, ...rest: [string?, (Event | "undo")?]) => {
  store.apply.mockImplementationOnce(async () => (store.shop.value = next));
  await act(event, ...rest);
  await nextTick();
};
const texts = () => messages.value.map((m) => m.text);

beforeEach(async () => {
  messages.value = [];
  await change({ type: "remove", sku: "a" }, holds("Remove a", "b"), "a is removed.", "undo");
});

it("offers to take back a change of the cart", () => {
  messages.value[0]!.action!.run();
  expect(store.apply).toHaveBeenLastCalledWith({ type: "undo" });
});
it("takes the offer away when the cart changes again, because undo takes back the newest change", async () => {
  await change({ type: "remove", sku: "b" }, holds("Remove b"), "b is removed.", "undo");
  expect(texts()).toEqual(["b is removed."]);
});
it("keeps the offer when something else changes", async () => {
  await change({ type: "view", item: 1 }, holds("Remove a", "b"));
  expect(texts()).toEqual(["a is removed."]);
});
it("offers the way to the cart after something came into it, and only then", async () => {
  await change({ type: "add", sku: "c", qty: 1 }, holds("Add c", "b", "c"), "c is in your cart.", "undo");
  expect(messages.value.map((m) => [m.text, m.added, m.action?.name])).toEqual([["c is in your cart.", true, "Undo"]]);
  await change({ type: "remove", sku: "c" }, holds("Remove c", "b"), "c is removed.", "undo");
  expect(messages.value.map((m) => m.added)).toEqual([false]);
});
