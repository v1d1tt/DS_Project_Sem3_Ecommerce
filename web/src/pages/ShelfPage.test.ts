import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import type { Book, BrowseResult } from "../engine/protocol";
import ShelfPage from "./ShelfPage.vue";

// The engine is faked: `browse` fails or answers as each test says.
const h = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("../engine/client", () => ({ engine: () => ({ call: h.call }) }));

const book = (index: number): Book => ({
  index,
  id: `b${index}`,
  title: `Book ${index}`,
  author: "Someone",
  translator: null,
  culture: "Greek",
  kind: "epic",
  era: "ancient",
  edition_year: 1900,
  blurb: "",
  tags: [],
  price_cents: 1000 + index * 100,
  format: "paperback",
  pages: 100,
});
const books = [book(0), book(1)];
const answer = { query: "", terms: [], sort: "relevance", books: [0, 1], completion: null, price_active: false } as unknown as BrowseResult;

function engineWhereBrowse(browse: () => Promise<unknown>) {
  h.call.mockImplementation(async (method: string) => {
    if (method === "books") return { value: books, ms: 0 };
    if (method === "browse") return browse();
    throw new Error(`unexpected ${method}`);
  });
}

async function mountShelf() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/", component: ShelfPage }, { path: "/book/:id", component: ShelfPage }] });
  await router.push("/");
  await router.isReady();
  const wrapper = mount(ShelfPage, {
    global: { plugins: [router], stubs: { BestsellersStrip: true, RecentStrip: true, BrowseBar: true } },
  });
  await flushPromises();
  return wrapper;
}

describe("shelf page", () => {
  it("shows a failed first browse as a failure with Try again, not as an empty search", async () => {
    engineWhereBrowse(() => Promise.reject(new Error("browse broke")));
    const wrapper = await mountShelf();
    expect(wrapper.find("[role=alert]").text()).toContain("The engine did not answer: browse broke");
    expect(wrapper.find("[role=alert] button").text()).toBe("Try again");
    expect(wrapper.text()).not.toContain("No book matches");
  });

  it("comes back to the books when a later search answers", async () => {
    engineWhereBrowse(async () => ({ value: answer, ms: 0 }));
    const wrapper = await mountShelf();
    engineWhereBrowse(() => Promise.reject(new Error("browse broke")));
    await wrapper.find("input#q").setValue("bo");
    await flushPromises();
    expect(wrapper.find("[role=alert]").exists()).toBe(true);
    engineWhereBrowse(async () => ({ value: answer, ms: 0 }));
    await wrapper.find("input#q").setValue("book");
    await flushPromises();
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
    expect(wrapper.findAll("[data-testid=shelf-grid] li")).toHaveLength(2);
  });
});
