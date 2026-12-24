// @vitest-environment node
// The contract between the engine and the pages, with the built engine and the real catalogue.
// @ts-expect-error The web project has no Node types. This file runs in Node only.
import { readFileSync } from "node:fs";
import { parseQuery } from "vue-router";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { problemsOf, SAMPLE } from "../cart/address";
import { flip } from "../list/chips";
import { classOf } from "../shop/catalogue";
import { dayText, longest, workingDay } from "../shop/format";
import { readQuery, SORTS } from "../shop/query";
import { METHODS, type EngineApi, type Method } from "./api";
import { Engine, initSync } from "./pkg/engine.js";
import type { Event, Shop } from "./types";

const NOW = Date.UTC(2026, 11, 24, 15);
let catalog: string;
let items: number[];
beforeAll(() => {
  initSync({ module: readFileSync("web/src/engine/pkg/engine_bg.wasm") });
  catalog = readFileSync("web/src/generated/catalog.json", "utf8");
  items = (JSON.parse(catalog) as { products: { item: number }[] }).products.map((p) => p.item);
});

let engine: EngineApi;
const open = () => new Engine(catalog) as unknown as EngineApi;
beforeEach(() => { engine = open(); });

/** A colour and size that has stock, of a product from the start of the catalogue. */
const inStock = (n = 0) => engine.choices(items[n]!).find((c) => c.left > 0)!.sku;
const order = (over: Partial<Extract<Event, { type: "place" }>> = {}): Event => {
  const { email, ...address } = SAMPLE;
  return { type: "place", at: NOW, email, address, note: "", ...over };
};
/** The message of the error that an event gives. */
function refused(event: unknown): string {
  try {
    engine.apply(event as Event);
  } catch (error) {
    return (error as Error).message;
  }
  return "no error";
}
/** A shop with something in every part. */
function used(): Shop {
  engine.apply({ type: "add", sku: inStock(0), qty: 1 });
  engine.apply(order());
  engine.apply({ type: "add", sku: inStock(1), qty: 2 });
  engine.apply({ type: "add", sku: inStock(2), qty: 1 });
  engine.apply({ type: "later", sku: inStock(2) });
  engine.apply({ type: "promo", code: "bigfit" });
  engine.apply({ type: "save", item: items[3]!, on: true });
  engine.apply({ type: "compare", item: items[4]!, on: true });
  engine.apply({ type: "view", item: items[5]! });
  return engine.apply({ type: "review", item: items[0]!, stars: 4, fit: "expected", title: "Good", text: "Fits.", name: "Sam", at: NOW });
}

describe("the calls that the pages use", () => {
  it("all answer", () => {
    const args: { [M in Method]: () => Parameters<EngineApi[M]> } = {
      browse: () => [readQuery({ q: "lamp" })], suggest: () => ["lam", null], related: () => [items[0]!], choices: () => [items[0]!], cards: () => [items.slice(0, 3)],
      popular: () => ["furniture", null, 3], shop: () => [], apply: () => [{ type: "empty" }], save: () => [], load: () => [engine.save()], desk: () => [NOW],
    };
    for (const method of METHODS) expect((engine[method] as (...a: unknown[]) => unknown).apply(engine, args[method]()), method).toBeTruthy();
    expect(Object.keys(args)).toEqual(METHODS);
  });
  it("gives each product the size class that the page computes", () => {
    const cards = engine.cards(items);
    expect(cards).toHaveLength(items.length);
    expect(cards.filter((c) => c.size_class !== classOf(longest(c.size))).map((c) => c.slug)).toEqual([]);
  });
});

describe("an event with a wrong value", () => {
  const events: [string, () => unknown][] = [
    ["an unknown type", () => ({ type: "nope" })],
    ["a missing field", () => ({ type: "add" })],
    ["a number as text", () => ({ type: "add", sku: inStock(), qty: "1" })],
    ["a negative quantity", () => ({ type: "add", sku: inStock(), qty: -1 })],
    ["half a unit", () => ({ type: "add", sku: inStock(), qty: 1.5 })],
    ["zero units", () => ({ type: "add", sku: inStock(), qty: 0 })],
    ["an unknown product", () => ({ type: "add", sku: "1-red", qty: 1 })],
    ["an unknown code", () => ({ type: "promo", code: "FREE" })],
    ["an unknown delivery", () => ({ type: "delivery", id: "drone" })],
    ["an unknown order", () => ({ type: "step", number: "Y-00000", to: "packed", at: NOW })],
    ["six stars", () => ({ type: "review", item: items[0], stars: 6, fit: "expected", title: "", text: "", name: "", at: NOW })],
    ["a clock that is wrong", () => order({ at: 0 })],
    ["a price that is too high", () => ({ type: "price", item: items[0], price: 4_000_000_000, was: null })],
  ];
  it.each(events)("with %s gives a sentence and changes nothing", (_, event) => {
    engine.apply({ type: "add", sku: inStock(1), qty: 1 });
    const value = event();
    const before = engine.save();
    expect(refused(value)).toMatch(/^[A-Z][^{}]*\.$/);
    expect(engine.save()).toBe(before);
  });
  it("is a fifth product to compare", () => {
    for (const item of items.slice(0, 4)) engine.apply({ type: "compare", item, on: true });
    expect(refused({ type: "compare", item: items[4], on: true })).toBe("You can compare 4 products. Remove one first.");
    expect(engine.shop().compare).toHaveLength(4);
  });
});

describe("the order form and the engine", () => {
  beforeEach(() => { engine.apply({ type: "add", sku: inStock(), qty: 1 }); });

  it.each(["name", "line1", "city", "postcode", "country"] as const)("say the same sentence for an empty %s", (field) => {
    const { email: _, ...address } = SAMPLE;
    expect(refused(order({ address: { ...address, [field]: "  " } }))).toBe(problemsOf({ ...SAMPLE, [field]: "  " })[field]);
  });
  it.each(["", "sam", "sam@example", "sam@.com", "a@b@c.com", "a b@c.de"])("say the same sentence for the email address '%s'", (email) =>
    expect(refused(order({ email }))).toBe(problemsOf({ ...SAMPLE, email }).email));
  it("promise the same working days", () => {
    const placed = engine.apply(order()).orders[0]!;
    expect(placed.promise.map(dayText)).toEqual(placed.delivery.days.map((n) => dayText(workingDay(NOW, n))));
  });
});

describe("save and load", () => {
  it("give the same shop again", () => {
    const shop = used();
    const next = open().load(engine.save());
    expect(next).toEqual({ ...shop, notices: [] });
  });
  it.each([
    ["no text", () => ""], ["half a text", () => engine.save().slice(0, 200)], ["another version", () => engine.save().replace('"version":1', '"version":99')],
    ["a list", () => "[]"], ["null", () => "null"], ["a wrong type", () => engine.save().replace('"cart":[', '"cart":7,"x":[')],
  ] as [string, () => string][])("start fresh from %s, and say so", (_, damaged) => {
    used();
    const shop = engine.load(damaged());
    expect([shop.cart.lines, shop.orders, shop.saved, shop.reviews]).toEqual([[], [], [], []]);
    expect(shop.notices).toEqual(["We could not read what was saved on this device, so the store starts fresh."]);
    expect(engine.save()).toBe(open().save());
  });
});

describe("addresses", () => {
  const odd = [
    "q=%00%F0%9F%92%A1", `q=${"%F0%9F%92%A1".repeat(100)}`, `q=${"a ".repeat(5000)}`, "page=999999999&rating=999999999", "price=999999999-0", "fits=999999999xx",
    "colour=nope&maker=nope&material=nope&category=nope&in=nope", "a.nope=1&a.seats=many&a.seat-height=..&a.=1", "size=10,10,1&sale=1&stock=1&new=1",
  ];
  it.each([...odd, ...SORTS.map((s) => `sort=${s.id}`)])("get a list for %s", (address) => {
    const list = engine.browse(readQuery(parseQuery(address)));
    expect(list.page).toBeGreaterThanOrEqual(1);
    expect(list.page).toBeLessThanOrEqual(list.pages);
  });
  // FAULT: the search words set the filter, and a click on the checked box only adds the same filter.
  it.fails("lets the shopper untick a filter that the search words set", () => {
    const query = readQuery({ q: "red lamp" });
    const colour = () => engine.browse(query).facets.find((f) => f.id === "colour")!;
    flip(colour(), "red")(query);
    expect(colour().values.find((v) => v.id === "red")!.on).toBe(false);
  });
});
