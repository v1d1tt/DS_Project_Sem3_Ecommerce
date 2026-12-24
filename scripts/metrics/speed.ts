// Lighthouse, and the largest paint over a really slow line: 1.6 Mbit/s, 150 ms for each request, processor 4x slower.
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { createSecureServer } from "node:http2";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { chromium, type Browser } from "@playwright/test";
import { row, withPreview } from "./report.ts";

const PAGES = ["/", "/d/furniture?colour=green", "/p/ambrose-spindle-armchair", "/cart"];
const NAMES = "home, department with a filter, product, cart";
const BYTES_PER_SECOND = 1_600_000 / 8;
const DELAY = 150;
type Report = { categories: Record<string, { score: number }>; audits: Record<string, { numericValue: number }>; runtimeError?: { message: string } };

async function lighthouse(url: string): Promise<Report> {
  const options = ["--quiet", "--output=json", "--output-path=stdout", "--chrome-flags=--headless=new"];
  const { stdout } = await promisify(execFile)("npx", ["-y", "lighthouse@13.9.1", url, ...options], { maxBuffer: 1e8 });
  const report = JSON.parse(stdout) as Report;
  if (report.runtimeError) throw new Error(report.runtimeError.message);
  return report;
}

/** An HTTP/2 proxy in front of the preview, which sends all answers through one narrow line. */
async function slowLine(target: string) {
  const folder = mkdtempSync(join(tmpdir(), "metrics-tls-"));
  const [key, cert] = [join(folder, "key.pem"), join(folder, "cert.pem")];
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=localhost", "-keyout", key, "-out", cert], { stdio: "ignore" });
  let free = 0; // when the line has sent all that waits
  const server = createSecureServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([name]) => !name.startsWith(":")));
    req.pipe(request(target + req.url, { method: req.method, headers: { ...headers, host: new URL(target).host } }, async (answer) => {
      const parts: Buffer[] = [];
      for await (const part of answer) parts.push(part as Buffer);
      const body = Buffer.concat(parts);
      await sleep(DELAY);
      if (res.stream.destroyed) return;
      const { connection: _a, "keep-alive": _b, "transfer-encoding": _c, ...kept } = answer.headers;
      res.writeHead(answer.statusCode!, kept);
      for (let at = 0; at < body.length && !res.stream.destroyed; at += 4096) {
        const piece = body.subarray(at, at + 4096);
        free = Math.max(free, performance.now()) + (piece.length / BYTES_PER_SECOND) * 1000;
        await sleep(free - performance.now());
        res.write(piece);
      }
      res.end();
    }));
  }).listen(0);
  rmSync(folder, { recursive: true });
  return { base: `https://localhost:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}

async function paint(browser: Browser, url: string) {
  const context = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  await (await context.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(url, { waitUntil: "load", timeout: 90_000 });
  await page.waitForTimeout(3500);
  const found = await page.evaluate(() => new Promise<{ largest: number; shift: number }>((done) => {
    let largest = 0;
    let shift = 0;
    new PerformanceObserver((list) => { for (const e of list.getEntries()) largest = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) shift += e.value;
    }).observe({ type: "layout-shift", buffered: true });
    setTimeout(() => done({ largest, shift }), 200);
  }));
  await context.close();
  return found;
}

export const speed = () => withPreview(async (base) => {
  const reports: Report[] = [];
  for (const path of PAGES) reports.push(await lighthouse(base + path));

  const line = await slowLine(base);
  const browser = await chromium.launch();
  const slow: number[] = [];
  const shifts = reports.map((r, i) => ({ path: PAGES[i]!, shift: r.audits["cumulative-layout-shift"]!.numericValue }));
  try {
    for (const path of PAGES) {
      const runs = [];
      for (let i = 0; i < 3; i++) runs.push(await paint(browser, line.base + path));
      slow.push(runs.map((r) => r.largest).sort((a, b) => a - b)[1]!);
      shifts.push(...runs.map((r) => ({ path, shift: r.shift })));
    }
  } finally {
    await browser.close();
    line.close();
  }

  const scores = (category: string) => reports.map((r) => Math.round(r.categories[category]!.score * 100));
  const seconds = (ms: number[]) => ms.map((t) => `${(t / 1000).toFixed(1)} s`).join(", ");
  const paints = [0, 2].map((i) => reports[i]!.audits["largest-contentful-paint"]!.numericValue);
  const agentic = scores("agentic-browsing");
  const worst = shifts.sort((a, b) => b.shift - a.shift)[0]!;
  row(`Lighthouse performance, mobile (${NAMES})`, scores("performance").join(", "), "95 or more, with photos", scores("performance").every((s) => s >= 95));
  for (const [category, name] of [["accessibility", "accessibility"], ["best-practices", "best practices"], ["seo", "SEO"]] as const) {
    row(`Lighthouse ${name}, mobile (${NAMES})`, scores(category).join(", "));
  }
  row("Lighthouse agentic browsing score", agentic.join(", "), "100", agentic.every((s) => s === 100));
  row("Largest paint, mobile (home, product)", seconds(paints), "under 2.5 s, with photos", paints.every((t) => t < 2500));
  row(`Largest paint over a slow line (${NAMES})`, seconds(slow));
  row("Layout shift", worst.shift < 0.001 ? 0 : `${worst.shift.toFixed(3)} on ${worst.path}`, "under 0.02", worst.shift < 0.02);
});
