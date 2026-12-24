// @vitest-environment node
// The preview server answers as vercel.json promises. The middleware is called with no network.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hosting } from "./hosting.ts";

const host = JSON.parse(readFileSync("vercel.json", "utf8")) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
const promised = (source: string) => Object.fromEntries(host.headers.find((h) => h.source === source)!.headers.map((h) => [h.key.toLowerCase(), h.value]));

let tmp: string;
type Handler = (req: unknown, res: unknown, next: () => void) => void;
let handle: Handler;
beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "hosting-"));
  writeFileSync(join(tmp, "secret.txt"), "secret");
  for (const file of ["index.html", "help.html", "404.html", "shell.html", "assets/app.js", "photos/1/a.avif"]) {
    mkdirSync(dirname(join(tmp, "dist", file)), { recursive: true });
    writeFileSync(join(tmp, "dist", file), file);
  }
  const server = { config: { root: tmp, build: { outDir: "dist" } }, middlewares: { use: (h: Handler) => { handle = h; } } };
  (hosting().configurePreviewServer as (s: unknown) => void)(server);
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function get(url: string, accept = "") {
  const headers: Record<string, string> = {};
  const out = { status: 0, headers, body: "", passed: false };
  const res = {
    setHeader: (key: string, value: string) => { headers[key.toLowerCase()] = value; },
    hasHeader: (key: string) => key.toLowerCase() in headers,
    writeHead(status: number, more: Record<string, string> = {}) { out.status = status; for (const [k, v] of Object.entries(more)) res.setHeader(k, v); return res; },
    end: (body?: Buffer) => { if (body) out.body = (headers["content-encoding"] === "br" ? brotliDecompressSync(body) : body).toString(); },
  };
  handle({ url, headers: { "accept-encoding": accept } }, res, () => { out.passed = true; });
  return out;
}

describe("the preview server", () => {
  it.each([["/", "index.html"], ["/help", "help.html"], ["/help?x=1", "help.html"], ["/orders/Y-10482", "shell.html"]])("answers %s with %s", (url, file) => {
    const page = get(url);
    expect([page.status, page.body, page.headers["content-type"]]).toEqual([200, file, "text/html; charset=utf-8"]);
    expect(page.headers).toMatchObject({ ...promised("/(.*)"), "cache-control": "public, max-age=0, must-revalidate" });
  });
  it.each([["/desk", "/manager"], ["/desk?a=1", "/manager?a=1"], ["/help/", "/help"], ["/help.html", "/help"], ["/index.html", "/"], ["/d/tools/?page=2", "/d/tools?page=2"]])("moves %s to %s for good", (from, to) => {
    const answer = get(from);
    expect([answer.status, answer.headers.location]).toEqual([308, to]);
  });
  it.each(["/nothing", "/orders/1/2", "/%2e%2e%2fsecret.txt", "/..%2fsecret.txt"])("answers %s with the 404 page and status 404", (url) => {
    const page = get(url);
    expect([page.passed, page.status, page.body]).toEqual([false, 404, "404.html"]);
  });
  it.each(["/%zz", "/p/%E0%A4%A"])("refuses %s, an address with a broken character", (url) => {
    expect([get(url).status, get(url).passed]).toEqual([400, false]);
  });
  it("keeps built files for a year and photos for a week", () => {
    expect(get("/assets/app.js").headers).toMatchObject(promised("/assets/(.*)"));
    const photo = get("/photos/1/a.avif");
    expect(photo.passed).toBe(true);
    expect(photo.headers).toMatchObject(promised("/(photos|models|share)/(.*)"));
  });
  it("compresses text for a browser that takes it", () => {
    const page = get("/help", "gzip, br");
    expect([page.headers["content-encoding"], page.body]).toEqual(["br", "help.html"]);
  });
});
