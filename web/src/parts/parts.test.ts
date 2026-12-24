import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { units } from "../shop/prefs";
import PageHead from "./PageHead.vue";
import Price from "./Price.vue";
import Qty from "./Qty.vue";
import Rich from "./Rich.vue";
import SpaceFields from "./SpaceFields.vue";
import Stars from "./Stars.vue";

afterEach(() => { units.value = "cm"; });

describe("the number field", () => {
  const field = (value = 2, max = 5) => mount(Qty, { props: { value, max, label: "Quantity" } });
  it.each([["4", "4", 4], ["99", "5", 5], ["0", "1", 1], ["-3", "1", 1], ["", "1", 1], ["abc", "1", 1], ["2.6", "3", 3], ["1e9", "5", 5]])("reads '%s' as %s", async (typed, shown, qty) => {
    const part = field();
    await part.get("input").setValue(typed);
    expect([part.get("input").element.value, part.emitted("change")]).toEqual([shown, [[qty]]]);
  });
  it("says nothing when the number stays the same", async () => {
    const part = field(1);
    await part.get("input").setValue("x");
    expect([part.get("input").element.value, part.emitted("change")]).toEqual(["1", undefined]);
  });
  it("adds and takes away one", async () => {
    const part = field();
    for (const button of part.findAll("button")) await button.trigger("click");
    expect(part.emitted("change")).toEqual([[1], [3]]);
  });
  it("turns off the button at each limit", () => {
    const off = (value: number) => field(value).findAll("button").map((b) => b.element.disabled);
    expect([off(1), off(3), off(5)]).toEqual([[true, false], [false, false], [false, true]]);
  });
});

describe("the price", () => {
  const price = (props: { price: number; was: number | null; from?: boolean }) => mount(Price, { props }).text().replace(/\s+/g, " ");
  it("shows one amount", () => expect(price({ price: 1900, was: null })).toBe("$19.00"));
  it("says 'from' when sizes have other prices", () => expect(price({ price: 1900, was: null, from: true })).toBe("from$19.00"));
  it("shows the old price of an offer, struck through, and what the shopper saves", () => {
    const part = mount(Price, { props: { price: 1900, was: 2500 } });
    expect([part.get("s").text(), part.text().replace(/\s+/g, " ")]).toEqual(["$25.00", "$19.00, was $25.00, Save $6"]);
  });
  it("keeps the cents of a saving that is not whole", () => expect(price({ price: 1950, was: 2500 })).toContain("Save $5.50"));
});

describe("the head of a page", () => {
  const head = (props: { rod?: number; stairs?: boolean }) => { const part = mount(PageHead, { props: { title: "Help", ...props } }); return [part.classes().join(" "), part.find(".stairs").exists()]; };
  it("has a colour only for a size", () => expect([head({ rod: 3 }), head({}), head({ stairs: true })]).toEqual([["head rod-3", false], ["head bare", false], ["head bare", true]]));
  it("turns its buttons light on the ink of 75 to 100 cm", () => expect(head({ rod: 7 })[0]).toBe("head rod-7 on-dark"));
});

describe("the stars", () => {
  const stars = (rating: number, count?: number) => mount(Stars, { props: { rating, ...(count === undefined ? {} : { count }) } });
  it("fill to the nearest half star", () =>
    expect([0, 1, 4.2, 4.3, 4.8, 5].map((r) => stars(r).get("svg svg").attributes("width"))).toEqual(["0", "18", "72", "80", "90", "90"]));
  it("say the rating and the number of ratings", () => {
    expect(stars(4.3, 12).attributes("aria-label")).toBe("4.3 out of 5 stars, 12 ratings");
    expect([stars(4.3).attributes("aria-label"), stars(4.3).find(".count").exists()]).toEqual(["4.3 out of 5 stars", false]);
  });
});

describe("rich text", () => {
  it("changes its measures when the units change", async () => {
    const part = mount(Rich, { props: { text: "{82cm} wide" } });
    expect(part.text()).toBe("82 cm wide");
    units.value = "in";
    await nextTick();
    expect(part.text()).toBe("32½ in wide");
  });
});

describe("the fields for a free space", () => {
  const type = async (text: string) => {
    const part = mount(SpaceFields, { props: { modelValue: { w: null, d: null, h: null } } });
    const field = part.get("input");
    await field.setValue(text);
    await field.trigger("change");
    return [field.element.value, (part.emitted("update:modelValue")!.at(-1)![0] as { w: number | null }).w];
  };
  it.each([["30.3", "30.3", 303], ["30,5", "30.5", 305], ["0", "", null], ["abc", "", null], ["-5", "", null], ["99999999", "9999.9", 99_999]])("reads '%s' as %s", async (text, shown, mm) => expect(await type(text)).toEqual([shown, mm]));
  it("keeps a tenth of an inch", async () => {
    units.value = "in";
    expect(await type("31.3")).toEqual(["31.3", 795]);
  });
});
