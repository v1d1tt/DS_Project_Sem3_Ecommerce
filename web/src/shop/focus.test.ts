import { beforeEach, expect, it, vi } from "vitest";
import { keepFocus } from "./focus";

const by = (id: string) => document.getElementById(id)!;
beforeEach(() => {
  document.body.innerHTML = `<main id="main" tabindex="-1"><h1>Cart</h1>
    <ul><li id="one"><a href="/1" tabindex="-1">photo</a><a href="/1" id="name-1">one</a><button id="x-1">Remove</button></li><li id="two"><a href="/2" id="name-2">two</a><button id="x-2">Remove</button></li></ul>
    <p id="next"><button id="pack">Pack it</button></p><details><summary id="more">More</summary><button id="in">In</button></details></main>`;
  keepFocus(by("main"));
});
const now = (id: string) => vi.waitFor(() => expect(document.activeElement!.id).toBe(id));

it("goes to the next line, or to the one before the last line", async () => {
  by("x-1").focus();
  by("one").remove();
  await now("name-2");
});
it("goes to the line before when the last one is gone", async () => {
  by("x-2").focus();
  by("two").remove();
  await now("name-1");
});
it("goes on near the place of a button that is gone", async () => {
  by("pack").focus();
  by("next").remove();
  await now("more");
});
it("does not stop at a neighbour that went away too", async () => {
  const list = by("one").parentElement!;
  by("x-1").focus();
  by("one").remove();
  by("two").remove();
  list.innerHTML = `<li><a href="/3" id="name-3">three</a></li>`;
  await now("name-3");
});
it("leaves the focus alone when it is somewhere else", async () => {
  by("x-1").focus();
  by("pack").focus();
  by("one").remove();
  await new Promise((done) => setTimeout(done, 20));
  expect(document.activeElement!.id).toBe("pack");
});
