import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { SHOE_SIZES } from "../../../scripts/catalog/files";
import HelpPage from "../pages/HelpPage.vue";
import { shoeSizes } from "./shoes";

describe("shoe sizes", () => {
  it("gives the foot length in mm and the UK size for an EU size", () =>
    expect([36, 39, 42, 46].map((eu) => shoeSizes(eu, eu)[0])).toEqual([
      { eu: 36, foot: 225, uk: 3.5 }, { eu: 39, foot: 245, uk: 5.5 }, { eu: 42, foot: 265, uk: 8 }, { eu: 46, foot: 292, uk: 11 },
    ]));
  it("starts the UK count again after kids' size 13", () => expect(shoeSizes(28, 34).map((s) => s.uk)).toEqual([10, 11, 11.5, 12.5, 13, 1, 2]));
  it("gives each EU size one line, each with a longer foot", () => {
    const all = shoeSizes(28, 46);
    expect(all.map((s) => s.eu)).toEqual(Array.from({ length: 19 }, (_, i) => 28 + i));
    expect(all.every((s, i) => i === 0 || s.foot > all[i - 1]!.foot)).toBe(true);
  });
});

describe("the size tables on the help page", () => {
  const page = mount(HelpPage, { global: { stubs: { TextPage: { template: "<div><slot /></div>" }, RouterLink: true } } });
  const [adults, kids] = page.findAll("#shoe-sizes table").map((t) => t.findAll("tbody th").map((th) => th.text()));
  it.each(Object.entries(SHOE_SIZES))("have a line for every size of the scale %s", (scale, sizes) => {
    const table = scale === "eu-kids" ? kids : adults;
    expect(sizes.filter((size) => !table!.includes(size))).toEqual([]);
  });
});
