import { flushPromises, shallowMount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import type { Event, Shop } from "../engine/types";
import AddressFields from "../cart/AddressFields.vue";
import { SAMPLE } from "../cart/address";
import { buyer } from "../shop/prefs";
import { messages } from "../shop/say";
import { apply, shop } from "../shop/store";
import CheckoutPage from "./CheckoutPage.vue";

const push = vi.hoisted(() => vi.fn(() => new Promise(() => undefined)));
vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("../shop/store", async () => ({ shop: (await import("vue")).shallowRef(null), apply: vi.fn() }));

const line = { sku: "1-red", item: 1, name: "Lamp", qty: 1, size_class: 3, total: 100, photo: { src: "/1" }, size: { w: 1, d: 1, h: 1 } };
const holding = (lines: object[], notices: string[] = []) => ({ cart: { lines, notices, count: lines.length, delivery: [] }, orders: [{ number: "Y-10482" }] }) as unknown as Shop;
const open = () => shallowMount(CheckoutPage, { global: { stubs: { AddressFields: { ...AddressFields, render: () => null }, PageHead: false } } });

it("keeps the cart on the screen until the page of the order comes, and sends no spaces around the address", async () => {
  shop.value = holding([line]);
  buyer.value = { ...SAMPLE, name: " Sam Taylor " };
  vi.mocked(apply).mockImplementation(async () => (shop.value = holding([])));
  const page = open();
  await page.get("form").trigger("submit");
  await flushPromises();
  expect(push).toHaveBeenCalledWith({ path: "/orders/Y-10482", state: { fresh: true } });
  expect(page.text()).toContain("Lamp");
  expect(page.text()).not.toContain("Nothing to pay for yet");
  expect((vi.mocked(apply).mock.calls[0]![0] as Extract<Event, { type: "place" }>).address.name).toBe("Sam Taylor");
});
it("says what is sold out", () => {
  shop.value = holding([line, { ...line, sku: "2-red", qty: 0 }], ["Clock is sold out."]);
  expect(open().get("[role=status]").text()).toBe("Clock is sold out.");
});
it("gives a typed address back after the sample details", async () => {
  shop.value = holding([line]);
  const typed = { ...SAMPLE, name: "Ada Hill", line1: "4 Mill Lane" };
  buyer.value = { ...typed };
  const page = open();
  await page.findAll("button").find((b) => b.text() === "Use sample details")!.trigger("click");
  expect(buyer.value.name).toBe(SAMPLE.name);
  messages.value.at(-1)!.action!.run();
  expect(buyer.value).toEqual(typed);
});
