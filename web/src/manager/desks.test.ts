import { flushPromises, shallowMount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import type { Card, Desk } from "../engine/types";
import PageHead from "../parts/PageHead.vue";
import PackDesk from "./PackDesk.vue";
import PriceDesk from "./PriceDesk.vue";
import { desk } from "./desk";

const card = (item: number, name: string, sizes: number) => ({ item, name, slug: name, price: item * 100, was: null, sizes, colour: 0, colours: [{ photo: { src: "/1" } }] }) as unknown as Card;
const cards = new Map([[1, card(1, "lamp", 0)], [2, card(2, "loafer", 5)], [3, card(3, "clock", 0)]]);
/** The record of the loafer comes when the test says so. */
const record = vi.hoisted(() => ({ come: () => undefined as void }));

vi.mock("vue-router", () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({}) }));
vi.mock("../shop/product", () => ({ loadDetail: () => new Promise((done) => { record.come = () => done({ sizes: [] }); }) }));
vi.mock("../shop/store", async () => ({
  shop: (await import("vue")).shallowRef(null),
  engine: async () => ({ cards: async ([item]: number[]) => [cards.get(item!)], choices: async () => [], suggest: async (text: string) => ({ cards: [...cards.values()].filter((c) => c.name.startsWith(text)) }) }),
}));

it("shows the product that was asked for last, also when an older answer comes later", async () => {
  desk.value = { top: [{ card: cards.get(1) }], queue: [], moving: [] } as unknown as Desk;
  const part = shallowMount(PriceDesk);
  await flushPromises();
  for (const text of ["loa", "clo"]) {
    await part.get("#find").setValue(text);
    await flushPromises();
    await part.get(".find li button").trigger("click");
  }
  await flushPromises();
  record.come();
  await flushPromises();
  expect(part.get("h3").text()).toBe("clock");
});
it("says which price is too high", async () => {
  const part = shallowMount(PriceDesk);
  await flushPromises();
  await part.get("#price").setValue("99999999999");
  expect(part.get("#price-problem").text()).toBe("The highest price is $10,000,000.00");
});
it("says so when no order is left to work on", () => {
  expect(shallowMount(PackDesk).findComponent(PageHead).props("title")).toBe("All orders are delivered");
});
