import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { createMemoryHistory, RouterView } from "vue-router";
import type { Request } from "../engine/api";
import { Engine, initSync } from "../engine/pkg/engine.js";
import wasm from "../engine/pkg/engine_bg.wasm?url&inline";
import catalog from "../generated/catalog.json?raw";
import { makeRouter } from "../router";
import { setPage, type Tools } from "../shop/page";
import type { ProductDetail } from "../shop/product";
import { messages } from "../shop/say";
import { apply, engine, shop } from "../shop/store";

// The pages with the built engine and the real catalogue. The engine answers here and not in a worker.
initSync({ module: Uint8Array.from(atob(wasm.split(",")[1]!), (c) => c.charCodeAt(0)) });
class Port {
  onmessage?: (event: { data: unknown }) => void;
  engine = new Engine(catalog) as unknown as Record<string, (...args: unknown[]) => unknown>;
  postMessage({ id, method, args }: Request) {
    const copy = structuredClone(args);
    queueMicrotask(() => this.onmessage!({ data: { id, ok: true, value: this.engine[method]!(...copy) } }));
  }
}
vi.mock("idb-keyval", () => {
  const disk = new Map<string, unknown>();
  return { get: async (key: string) => disk.get(key), set: async (key: string, value: unknown) => { disk.set(key, value); } };
});
const files = import.meta.glob<string>("../../public/data/p/*.json", { query: "?raw", import: "default" });

class Watcher { observe() {} disconnect() {} }
vi.stubGlobal("Worker", Port);
vi.stubGlobal("ResizeObserver", Watcher);
vi.stubGlobal("IntersectionObserver", Watcher);
vi.stubGlobal("matchMedia", () => ({ matches: false }));
vi.stubGlobal("scrollTo", () => {});
Object.assign(SVGElement.prototype, { getScreenCTM: () => ({ a: 1, e: 0 }) });
enableAutoUnmount(afterEach);

const tools: Tools = { engine, json: async <T>(path: string) => JSON.parse(await files[`../../public${path}`]!()) as T };
async function open(address: string) {
  const router = makeRouter(createMemoryHistory());
  router.beforeResolve(async (to) => { setPage(to.path, (await to.meta.load?.(to, tools)) ?? null); });
  await router.push(address);
  const Root = defineComponent(() => () => h(RouterView, { key: router.currentRoute.value.path }));
  const page = mount(Root, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  const press = async (text: string) => {
    await page.findAll("button").find((b) => b.text().includes(text))!.trigger("click");
    await flushPromises();
  };
  const at = () => decodeURIComponent(router.currentRoute.value.fullPath);
  return { page, press, at, router };
}

describe("a list", () => {
  it("can show the new products with the most popular first", async () => {
    const { page, at } = await open("/new");
    await page.get(".sort select").setValue("best");
    await flushPromises();
    expect(at()).toBe("/new?sort=popular");
    expect((page.get(".sort select").element as HTMLSelectElement).value).toBe("best");
  });
  it.each([
    ["/d/lighting?category=sofas", "In the whole store", "/search?category=sofas"],
    ["/d/furniture/sofas?price=-4000", "Without the category", "/d/furniture?price=-4000"],
    ["/new?category=wall-lights", "Without the filter for new things", "/search?category=wall-lights&sort=newest"],
    ["/new?maker=nobody", "Without the maker", "/new"],
  ])("goes to a wider page from %s", async (from, button, to) => {
    const { press, at } = await open(from);
    await press(button);
    expect(at()).toBe(to);
  });
  it("keeps a filter group open after its last choice goes away", async () => {
    const { page } = await open("/search?in=furniture&material=wood");
    const group = () => page.findAll(".side details").find((d) => d.text().startsWith("Material"))!;
    expect(group().attributes("open")).toBeDefined();
    await group().get("input:checked").setValue(false);
    await flushPromises();
    expect(group().findAll("input:checked")).toHaveLength(0);
    expect(group().attributes("open")).toBeDefined();
  });
  it("shows a price limit to the cent, as the chip does", async () => {
    const { page } = await open("/d/kitchen?price=-1999");
    expect([page.get(".chips li").text(), (page.findAll(".side .fields input")[1]!.element as HTMLInputElement).value]).toEqual(["Up to $19.99", "19.99"]);
  });
  it("keeps the choice between photos and scale for the next list, and the address goes first", async () => {
    const pressed = (page: Awaited<ReturnType<typeof open>>["page"]) => page.get(".views [aria-pressed=true]").text();
    const first = await open("/d/furniture");
    expect(pressed(first.page)).toBe("Photos");
    await first.press("To scale");
    expect([pressed(first.page), first.at()]).toEqual(["To scale", "/d/furniture?view=scale"]);
    const next = await open("/d/lighting");
    expect(pressed(next.page)).toBe("To scale");
    await next.press("Photos");
    expect([pressed(next.page), pressed((await open("/deals")).page), pressed((await open("/deals?view=scale")).page)]).toEqual(["Photos", "Photos", "To scale"]);
  });
});

describe("the space planner", () => {
  const chair = async () => JSON.parse(await files["../../public/data/p/pim-swivel-armchair.json"]!()) as ProductDetail;
  it("says that the width is full, or that a shared plan is too wide", async () => {
    const { item, size } = await chair();
    expect((await open(`/fit?fits=${size.w * 2}x900x900&with=${item},${item}`)).page.get(".plan .rest").text()).toContain("The width is full.");
    expect((await open(`/fit?fits=${size.w}x900x900&with=${item},${item}`)).page.get(".plan .rest").text()).toContain("This is 79 cm too wide for the space.");
  });
  it("keeps more than eight things", async () => {
    const { item } = await chair();
    expect((await open(`/fit?fits=9900x900x900&with=${Array(9).fill(item).join(",")}`)).page.findAll(".plan li")).toHaveLength(9);
  });
  it("starts empty when the new space is too shallow for the things in it", async () => {
    const { item } = await chair();
    const { page, at } = await open(`/fit?fits=2000x900x900&with=${item}`);
    await page.findAll(".space input")[1]!.setValue("10");
    await flushPromises();
    expect(at()).toBe("/fit?fits=2000x100x900");
  });
  it("puts in only things that go in with the front to the visitor", async () => {
    const { page } = await open("/fit?fits=2000x600x900");
    const deep = page.findAll(".cards > li").filter((li) => Number(li.get(".measure").text().match(/D ([\d.]+)/)![1]) > 60 && li.find("button.line").exists());
    expect(deep.length).toBeGreaterThan(0);
    expect(deep.map((li) => li.get("button.line").text())).toEqual(deep.map(() => "Goes in only turned"));
  });
});

describe("the home page", () => {
  it("counts again after another width", async () => {
    const { page } = await open("/");
    const button = () => page.get(".band button[type=submit]").text();
    const before = button();
    await page.get(".band .space input").setValue("30");
    await flushPromises();
    expect(button()).toMatch(/^See \d+ products that fit$/);
    expect(button()).not.toBe(before);
  });
  it("shows the deals on one shelf from the largest down, each with its old price", async () => {
    const { page } = await open("/");
    expect(page.findAll("[aria-labelledby=deals] .shelf")).toHaveLength(1);
    const labels = page.findAll("[aria-labelledby=deals] .label");
    expect(labels).toHaveLength(6);
    for (const label of labels) expect(label.text()).toMatch(/cm.*\$[\d,.]+, was \$[\d,.]+/);
    const rods = labels.map((l) => Number(l.classes().find((c) => c.startsWith("rod-"))!.slice(4)));
    expect(rods).toEqual([...rods].sort((a, b) => b - a));
  });
});

describe("a product page", () => {
  it("puts a ceiling light only next to things of the size of a room", async () => {
    const { page, press } = await open("/p/seaglass-pendant");
    await press("Next to");
    expect(page.findAll(".things button").map((b) => b.text())).toEqual(["You", "Door"]);
  });
  it("offers a colour again when its stock is back", async () => {
    await apply({ type: "stock", sku: "122028-gold", count: 0 });
    const { page } = await open("/p/round-mirror-with-shelf");
    const gold = () => page.findAll(".colours label").find((l) => l.text().startsWith("Gold"))!;
    expect(gold().text()).toBe("Gold, sold out");
    await apply({ type: "stock", sku: "122028-gold", count: 5 });
    await flushPromises();
    expect([gold().text(), gold().classes("gone")]).toEqual(["Gold", false]);
  });
  it("has one element with the name of the photo when a card under it opens", async () => {
    const { page } = await open("/p/meridian-ridged-suitcase");
    await page.get(".row .name a").trigger("click");
    const named = page.findAll<HTMLElement>("[style*='view-transition-name']").map((e) => [e.classes("tile"), e.element.style.getPropertyValue("view-transition-name")]);
    expect(named).toEqual([[false, "none"], [true, "product-photo"]]);
  });
  it("gives a larger size the colour of its own length", async () => {
    const { page } = await open("/p/meridian-ridged-suitcase?size=large");
    expect([page.get(".buy .size").text(), page.get(".buy .size").classes("rod-7"), page.get(".product").classes("rod-7")]).toEqual(["78 cm", true, true]);
  });
  it("puts the number in the cart that it shows", async () => {
    // Of the light blue one only four are left.
    const { page, press } = await open("/p/clover-ceramic-garden-stool?colour=grey");
    await page.get(".buy .qty input").setValue("9");
    await page.get("input[value=light-blue]").trigger("change");
    await vi.waitFor(() => expect(page.get(".stock").text()).toBe("Only 4 left"));
    const shown = Number((page.get(".buy .qty input").element as HTMLInputElement).value);
    expect(shown).toBe(4);
    await press("Add to cart");
    expect([shop.value!.cart.count, messages.value.at(-1)!.text]).toEqual([shown, "Clover ceramic garden stool is in your cart."]);
  });
  it("moves the focus to the review, and back to the button when the review goes", async () => {
    const { page, press } = await open("/p/pim-swivel-armchair");
    await press("Write a review");
    await page.get("input[name=stars][value='4']").setValue();
    await page.get("#r-text").setValue("It turns well.");
    await page.get(".reviews form").trigger("submit");
    await flushPromises();
    expect(document.activeElement?.textContent).toContain("It turns well.");
    await press("Delete my review");
    expect(document.activeElement?.textContent).toBe("Write a review");
  });
});
