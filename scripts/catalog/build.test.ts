// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { buildCatalog } from "./build.ts";

const broken = vi.hoisted(() => ({ message: "" }));
vi.mock("./read.ts", () => ({ readCatalog: () => { throw new Error(broken.message); } }));
afterEach(() => { broken.message = ""; });

// The dev server calls this from a timer: an error that is thrown there stops the server.
it("gives a broken shared file as a problem and does not throw", () => {
  broken.message = "catalog/store.json: this is not valid JSON (x)";
  expect(buildCatalog()).toEqual([broken.message]);
  broken.message = "Cannot read properties of undefined";
  expect(buildCatalog()).toEqual([expect.stringMatching(/^catalog: a shared file has a field that is missing or wrong \(Cannot read/)]);
});
