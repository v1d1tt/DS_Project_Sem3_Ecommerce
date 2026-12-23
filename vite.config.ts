import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";
import { readFileSync } from "node:fs";
import { catalogue } from "./scripts/catalog/vite.ts";

// `vite preview` sends the same security headers as Vercel, so e2e tests run under the real CSP.
const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
const siteHeaders = Object.fromEntries(vercel.headers[0]!.headers.map((h) => [h.key, h.value]));

export default defineConfig({
  root: "web",
  publicDir: "public",
  // <model-viewer> is a web component, not a Vue one.
  plugins: [catalogue(), vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === "model-viewer" } } })],
  // assetsInlineLimit 0: no data: URLs, so the CSP can stay at font-src 'self'.
  build: { outDir: "../dist", emptyOutDir: true, target: "es2023", assetsInlineLimit: 0 },
  worker: { format: "es" },
  server: { port: 5173, watch: { ignored: ["**/public/photos/**", "**/public/data/**"] } },
  preview: { headers: siteHeaders },
  test: {
    root: ".",
    environment: "jsdom",
    include: ["web/src/**/*.test.ts"],
  },
});
