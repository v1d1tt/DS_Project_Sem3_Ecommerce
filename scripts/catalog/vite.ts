// Vite plugin: keeps the generated catalogue files up to date. A mistake in catalog/ shows in the
// terminal and on the page, with the file and the field.
import type { Plugin } from "vite";
import { buildCatalog } from "./build.ts";

export function catalogue(): Plugin {
  return {
    name: "catalogue",
    buildStart() {
      const problems = buildCatalog({ quiet: true });
      if (problems.length) this.error(`${problems.length} problems in the catalogue:\n${problems.slice(0, 20).join("\n")}`);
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
    },
  };
}
