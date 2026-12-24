// Vite plugin: a change in the Rust code shows in the browser by itself. It builds a quick engine into
// target/engine and uses that one. npm run engine makes the small one for the repository.
// Without Rust the store runs with the engine in the repository.
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
import type { Plugin, ViteDevServer } from "vite";
import { TYPES, isFresh, pinned, usePath, version } from "./tools.ts";

const run = promisify(execFile);
const QUICK = "target/engine";

/** The first error of cargo, for the terminal and for the page. The rest often follows from it. */
export function firstError(output: string): { message: string; frame?: string; loc?: { file: string; line: number; column: number } } {
  const errors = output.trim().split(/\n\s*\n/).filter((part) => part.startsWith("error") && !/^error: (could not compile|aborting)/.test(part));
  const [first] = errors;
  if (!first) return { message: output.trim() };
  const [head, ...rest] = first.split("\n");
  const at = first.match(/--> (.+):(\d+):(\d+)/);
  const more = errors.length > 1 ? ` (and ${errors.length - 1} more)` : "";
  return {
    message: `${head}${more}`,
    ...(at ? { loc: { file: resolve(at[1]!), line: Number(at[2]), column: Number(at[3]) } } : {}),
    frame: rest.filter((line) => !line.includes("--> ")).join("\n"),
  };
}

export function engine(): Plugin {
  let ready = false;
  let busy = false;
  let again = false;

  async function build(server: ViteDevServer) {
    if (busy) { again = true; return; }
    busy = true;
    const { logger } = server.config;
    const start = performance.now();
    try {
      await Promise.all([
        run("cargo", ["build", "--quiet", "--color", "never", "--profile", "quick", "--target", "wasm32-unknown-unknown", "-p", "engine-wasm"])
          .then(() => run("wasm-bindgen", ["--target", "web", "--out-dir", QUICK, "--out-name", "engine", "target/wasm32-unknown-unknown/quick/engine_wasm.wasm"])),
        run("cargo", ["run", "--quiet", "--color", "never", "-p", "engine", "--example", "types", "--features", "types", "--", resolve("target/types.ts")]),
      ]);
      const types = readFileSync("target/types.ts", "utf8");
      if (types !== readFileSync(TYPES, "utf8")) writeFileSync(TYPES, types);
      ready = true;
      server.environments.client.moduleGraph.invalidateAll();
      server.ws.send({ type: "full-reload" });
      logger.info(`engine built in ${((performance.now() - start) / 1000).toFixed(1)} s`, { timestamp: true });
    } catch (error) {
      const problem = firstError(String((error as { stderr?: string }).stderr || error));
      logger.error([problem.message, problem.loc && `${problem.loc.file}:${problem.loc.line}:${problem.loc.column}`, problem.frame].filter(Boolean).join("\n"), { timestamp: true });
      server.ws.send({ type: "error", err: { ...problem, stack: "" } });
    }
    busy = false;
    if (again) { again = false; await build(server); }
  }

  return {
    name: "engine",
    apply: "serve",
    enforce: "pre",
    resolveId(source, importer) {
      if (ready && source === "./pkg/engine.js" && importer?.includes("/web/src/engine/")) return resolve(QUICK, "engine.js");
    },
    configureServer(server) {
      usePath();
      const missing = !version("cargo") ? "Rust (https://rustup.rs)" : version("wasm-bindgen") !== pinned() ? `wasm-bindgen ${pinned()} (npm run engine installs it)` : "";
      let timer: ReturnType<typeof setTimeout>;
      const changed = (path: string) => {
        if (!/\/engine(-wasm)?\/.*\.rs$/.test(resolve(path))) return;
        if (missing) { server.config.logger.warn(`The Rust code changed, but ${missing} is missing. The store runs with the engine in the repository.`); return; }
        clearTimeout(timer);
        timer = setTimeout(() => void build(server), 60);
      };
      server.watcher.add(["engine/src", "engine/examples", "engine-wasm/src"].filter((p) => existsSync(p)));
      server.watcher.on("change", changed).on("add", changed).on("unlink", changed);
      if (!isFresh()) changed("engine/src/lib.rs");
      const { printUrls } = server;
      server.printUrls = () => {
        printUrls();
        const at = server.resolvedUrls?.local[0];
        if (at) server.config.logger.info(`  ➜  All parts in all states: ${at}workbench\n  ➜  Store manager: ${at}manager\n`);
      };
    },
  };
}
