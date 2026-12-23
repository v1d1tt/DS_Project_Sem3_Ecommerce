// Runs the Rust engine (WASM) off the main thread.
import init, { Engine } from "./pkg/engine.js";
import catalogUrl from "../generated/catalog.json?url";
import type { Request, Response } from "./api";

const ready = Promise.all([init(), fetch(catalogUrl).then((r) => {
  if (!r.ok) throw new Error("The product list did not load.");
  return r.text();
})]).then(([, catalog]) => new Engine(catalog));

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, method, args } = event.data;
  let reply: Response;
  try {
    const engine = (await ready) as unknown as Record<string, (...a: unknown[]) => unknown>;
    reply = { id, ok: true, value: engine[method]!(...args) };
  } catch (error) {
    reply = { id, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply);
};
