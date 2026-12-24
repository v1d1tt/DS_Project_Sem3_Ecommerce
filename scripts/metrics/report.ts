// What the parts of npm run metrics share: the table and the preview of the built site.
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { preview } from "vite";

export const rows: string[] = [];
/** One line of the table. The name is the one in docs/metrics.md, where that file has the number. */
export function row(name: string, value: string | number, target = "-", met = true) {
  rows.push(`| ${name} | ${value}${met ? "" : " (misses the target)"} | ${target} |`);
}

/** PORT in the environment wins. */
export function freePort(): Promise<number> {
  return new Promise((done) => {
    const server = createServer().listen(Number(process.env.PORT ?? 0), () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => done(port));
    });
  });
}

/** Serves dist/ as the host does, for as long as the measurement runs. */
export async function withPreview(measure: (base: string) => Promise<void>) {
  const sources = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z", "web", "catalog", "engine/src", "scripts/site", "vercel.json"], { encoding: "utf8" });
  const newest = Math.max(...sources.split("\0").filter((file) => file && existsSync(file)).map((file) => statSync(file).mtimeMs));
  if (!existsSync("dist/index.html") || statSync("dist/index.html").mtimeMs < newest) throw new Error("dist/ is missing or older than the sources. Run npm run build.");
  const port = await freePort();
  const server = await preview({ logLevel: "silent", preview: { port, strictPort: true } });
  try {
    await measure(`http://localhost:${port}`);
  } finally {
    await server.close();
  }
}
