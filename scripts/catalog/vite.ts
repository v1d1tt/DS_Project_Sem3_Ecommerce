// Vite plugin: keeps the generated catalogue files up to date. A mistake in catalog/ shows in the
// terminal and on the page, with the file and the field.
import type { Plugin } from "vite";
import { buildCatalog } from "./build.ts";

export function catalogue(): Plugin {
  let problems: string[] = [];
  return {
    name: "catalogue",
    // Before Vite lists the files in web/public: it does not serve a file that it did not list.
    configResolved() { problems = buildCatalog({ quiet: true }); },
    buildStart() {
      if (problems.length) this.error(`${problems.length} problem${problems.length > 1 ? "s" : ""} in the catalogue:\n${problems.slice(0, 20).join("\n")}`);
    },
    configureServer(server) {
      server.watcher.add("catalog");
      let timer: ReturnType<typeof setTimeout>;
      const changed = (path: string) => {
        if (!/(^|\/)catalog\/.*\.json$/.test(path)) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          const problems = buildCatalog();
          if (problems.length) {
            server.config.logger.error(problems.join("\n"));
            server.ws.send({ type: "error", err: { message: problems.slice(0, 20).join("\n"), stack: "" } });
          } else server.ws.send({ type: "full-reload" });
        }, 60);
      };
      server.watcher.on("change", changed).on("add", changed).on("unlink", changed);
      // Vite answers with the start page when a file is missing. The host says 404, so do that here too.
      return () => server.middlewares.use((req, res, next) => {
        if (!req.originalUrl?.startsWith("/data/")) { next(); return; }
        res.writeHead(404).end();
      });
    },
  };
}
