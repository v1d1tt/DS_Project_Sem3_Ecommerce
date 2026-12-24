// @vitest-environment node
// On a fresh clone the product files do not exist until the plugin writes them.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { catalogue } from "./vite.ts";

const root = mkdtempSync(join(tmpdir(), "fresh-"));
vi.mock("./build.ts", () => ({
  buildCatalog: () => { mkdirSync(join(root, "public/data/p"), { recursive: true }); writeFileSync(join(root, "public/data/p/stool.json"), "{}"); return []; },
}));

let server: ViteDevServer;
let at: string;
beforeAll(async () => {
  mkdirSync(join(root, "public"));
  writeFileSync(join(root, "index.html"), "<h1>Start page</h1>");
  server = await createServer({ configFile: false, root, logLevel: "silent", plugins: [catalogue()], server: { port: 0, watch: null } });
  await server.listen();
  at = `http://localhost:${(server.httpServer!.address() as AddressInfo).port}`;
});
afterAll(async () => { await server.close(); rmSync(root, { recursive: true, force: true }); });

it("serves the product files from the first request on", async () => {
  const reply = await fetch(`${at}/data/p/stool.json`);
  expect([reply.status, reply.headers.get("content-type"), await reply.text()]).toEqual([200, "application/json", "{}"]);
});
it("says 404 for a product that is not there, and gives the start page for other addresses", async () => {
  expect((await fetch(`${at}/data/p/none.json`)).status).toBe(404);
  expect(await (await fetch(`${at}/p/none`, { headers: { accept: "text/html" } })).text()).toContain("Start page");
});
