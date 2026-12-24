// Vite plugin: `npm run preview` answers like the host does. It takes the headers, redirects and
// rewrites from vercel.json, serves /help from help.html, gives the 404 page with status 404 and
// compresses text. So browser tests and speed checks see what a visitor gets.
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import type { Plugin } from "vite";

interface Rule { source: string; destination: string }
interface Host { headers: { source: string; headers: { key: string; value: string }[] }[]; redirects: Rule[]; rewrites: Rule[] }

const host = JSON.parse(readFileSync("vercel.json", "utf8")) as Host;
/** Reads the two forms that vercel.json uses here: /orders/:number and /assets/(.*) */
const matches = (source: string, path: string) => new RegExp(`^${source.replace(/:\w+/g, "[^/]+")}$`).test(path);
const TEXT: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".xml": "application/xml; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".wasm": "application/wasm",
};

export function hosting(): Plugin {
  const packed = new Map<string, Buffer>();
  return {
    name: "hosting",
    configurePreviewServer(server) {
      const root = resolve(server.config.root, server.config.build.outDir);
      const file = (path: string) => { const f = join(root, path); return f.startsWith(root + sep) && existsSync(f) && statSync(f).isFile() ? f : undefined; };
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url!, "http://local");
        let path: string;
        try { path = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
        for (const rule of host.headers) if (matches(rule.source, path)) for (const h of rule.headers) res.setHeader(h.key, h.value);

        const moved = host.redirects.find((r) => matches(r.source, path))?.destination ?? (/.\/$|\.html$/.test(path) ? path.replace(/\/$|(\/index)?\.html$/, "") || "/" : undefined);
        if (moved) { res.writeHead(308, { location: moved + url.search }).end(); return; }

        const rewrite = host.rewrites.find((r) => matches(r.source, path))?.destination;
        const found = file(path) ?? file(path === "/" ? "/index.html" : `${path}.html`) ?? (rewrite && file(`${rewrite}.html`));
        const type = found ? TEXT[extname(found)] : TEXT[".html"];
        if (!type) { next(); return; }
        const body = found ?? join(root, "404.html");
        const key = `${body} ${statSync(body).mtimeMs}`;
        if (!packed.has(key)) packed.set(key, brotliCompressSync(readFileSync(body), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }));
        const small = req.headers["accept-encoding"]?.includes("br");
        if (!res.hasHeader("cache-control")) res.setHeader("cache-control", "public, max-age=0, must-revalidate");
        res.writeHead(found ? 200 : 404, { "content-type": type, ...(small ? { "content-encoding": "br" } : {}) });
        res.end(small ? packed.get(key) : readFileSync(body));
      });
    },
  };
}
