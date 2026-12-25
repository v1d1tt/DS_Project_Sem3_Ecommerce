// Each state of each states file mounts in jsdom. The engine runs here in the place of its worker.
import { flushPromises, mount } from "@vue/test-utils";
import { expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Request } from "../engine/api";
import { Engine, initSync } from "../engine/pkg/engine.js";
import wasm from "../engine/pkg/engine_bg.wasm?url&inline";
import catalog from "../generated/catalog.json?raw";
import { makeRouter } from "../router";
import State from "./State.vue";
import type { Stated } from "./states";

initSync({ module: Uint8Array.from(atob(wasm.split(",")[1]!), (c) => c.charCodeAt(0)) });
class Port {
  onmessage?: (event: { data: unknown }) => void;
  engine = new Engine(catalog) as unknown as Record<string, (...args: unknown[]) => unknown>;
  postMessage({ id, method, args }: Request) {
    queueMicrotask(() => this.onmessage!({ data: { id, ok: true, value: this.engine[method]!(...args) } }));
  }
}
const pages = import.meta.glob<string>("../../public/data/p/*.json", { query: "?raw", import: "default" });

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => {} }));
vi.mock("@google/model-viewer", () => ({}));
vi.stubGlobal("Worker", Port);
vi.stubGlobal("fetch", async (url: string) => {
  const text = await pages[`../../public${url}`]!();
  return { ok: true, json: async () => JSON.parse(text) as unknown };
});
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });

const files = import.meta.glob<Stated>("../**/*.states.ts", { import: "default" });

test("each shared part has a states file", () => {
  const parts = Object.keys(import.meta.glob("../parts/*.vue"));
  expect(parts.filter((path) => !(path.replace(".vue", ".states.ts") in files))).toEqual([]);
});

test("each state mounts without an error or a warning", async () => {
  const said: unknown[] = [];
  vi.spyOn(console, "warn").mockImplementation((...args) => said.push(args));
  vi.spyOn(console, "error").mockImplementation((...args) => said.push(args));
  const router = makeRouter(createMemoryHistory());
  for (const [path, load] of Object.entries(files)) {
    const part = await load();
    for (const [label, state] of Object.entries(part.list)) {
      const view = mount(State, { props: { part, label, state: { ...state, $closed: false } }, global: { plugins: [router] } });
      await flushPromises();
      expect(said, `${path}: ${label}`).toEqual([]);
      view.unmount();
    }
  }
}, 30_000);
