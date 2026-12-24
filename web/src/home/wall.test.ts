import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { classOf, departments, rooms } from "../shop/catalogue";
import Rooms from "./Rooms.vue";
import { rowsOf, second } from "./wall";

describe("the wall of departments", () => {
  const rows = rowsOf(departments).map((row) => row.map((d) => d.rod));
  it("has every department one time, in rows that add up to ten", () => {
    expect(rows.flat()).toHaveLength(departments.length);
    for (const row of rows) expect(row.reduce((a, b) => a + b)).toBe(10);
  });
  it("never has the same colour in two rows that touch", () => {
    for (const [i, row] of rows.entries()) expect(row.filter((rod) => rows[i + 1]?.includes(rod))).toEqual([]);
  });
  it("never has two steps of the same colour next to each other on a phone", () => {
    const steps = departments.map((d) => d.rod + (second(departments, d) ? 10 : 0)).sort((a, b) => a - b).map((n) => (n - 1) % 10);
    for (const [i, rod] of steps.entries()) expect(rod).not.toBe(steps[i + 1]);
  });
});

it("gives a room the colour of its product, not of the width of the photo", () => {
  const links = mount(Rooms, { global: { stubs: { RouterLink: { template: "<a><slot /></a>" } } } }).findAll(".room");
  expect(links).toHaveLength(rooms.length);
  for (const [i, r] of rooms.entries()) expect(links[i]!.classes()).toEqual(expect.arrayContaining([`rod-${classOf(r.side)}`, `len-${r.wide}`]));
});
