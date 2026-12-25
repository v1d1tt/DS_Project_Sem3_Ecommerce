import { mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { messages, say } from "../shop/say";
import Messages from "./Messages.vue";

vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
vi.mock("../shop/store", async () => ({ shop: (await import("vue")).shallowRef(null), apply: vi.fn() }));

afterEach(() => { messages.value = []; document.body.innerHTML = ""; });
const open = async (run = () => undefined) => {
  document.body.innerHTML = '<main id="main" tabindex="-1"><button id="add">Add</button></main><div id="app"></div>';
  const page = mount(Messages, { attachTo: "#app", global: { stubs: { TransitionGroup: { render(this: { $slots: { default: () => unknown } }) { return this.$slots.default(); } } } } });
  say("It is in your cart.", { name: "Undo", run });
  await nextTick();
  return page;
};
const add = () => document.getElementById("add")!;

it("gives the focus back to the part that had it", async () => {
  const page = await open();
  add().focus();
  page.get<HTMLButtonElement>(".do").element.focus();
  await page.get(".do").trigger("click");
  await nextTick();
  expect(messages.value).toEqual([]);
  expect(document.activeElement).toBe(add());
});
it("goes to the content when that part is gone", async () => {
  const page = await open(() => void add().remove());
  add().focus();
  page.get<HTMLButtonElement>(".do").element.focus();
  await page.get(".do").trigger("click");
  await nextTick();
  expect(document.activeElement?.id).toBe("main");
});
it("leaves the focus alone when a mouse closes it", async () => {
  const page = await open();
  add().focus();
  await page.get(".x").trigger("click");
  await nextTick();
  expect(document.activeElement).toBe(add());
});
