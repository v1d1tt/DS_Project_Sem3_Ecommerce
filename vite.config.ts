import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";
import { catalogue } from "./scripts/catalog/vite.ts";
import { engine } from "./scripts/engine/vite.ts";
import { hosting } from "./scripts/site/hosting.ts";

export default defineConfig({
  root: "web",
  publicDir: "public",
  // <model-viewer> is a web component, not a Vue one.
  plugins: [catalogue(), engine(), hosting(), vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === "model-viewer" } } })],
  // assetsInlineLimit 0: no data: URLs, so the CSP can stay at font-src 'self'.
  // cssCodeSplit false: all styles are 16 KB, so one file is faster than one for each part.
  // groups: without them a page asks for more than 20 very small files.
  build: {
    outDir: "../dist", emptyOutDir: true, target: "es2023", assetsInlineLimit: 0, cssCodeSplit: false, chunkSizeWarningLimit: 1200,
    rolldownOptions: { output: { codeSplitting: { groups: [
      { name: "vue", test: /node_modules\/(@vue|vue|vue-router)\//, priority: 2 },
      { name: "shop", test: /web\/src\/(shop|parts|engine|generated)\//, minShareCount: 2, priority: 1 },
    ] } } },
  },
  worker: { format: "es" },
  server: { port: 5173, watch: { ignored: ["**/target/**"] } },
  test: {
    // Some tests use the real engine and the whole catalogue. A busy computer needs more than the usual 5 s.
    testTimeout: 20_000,
    root: ".",
    environment: "jsdom",
    include: ["web/src/**/*.test.ts", "scripts/**/*.test.ts"],
  },
});
