// Runs the Rust engine (WASM) off the main thread.
import init, { Engine } from "./pkg/engine.js";
import catalogUrl from "../generated/catalog.json?url";
import type { Request, Response } from "./api";

const ready = Promise.all([init(), fetch(catalogUrl).then((r) => {
  if (!r.ok) throw new Error(`${r.status} for ${catalogUrl}`);
  return r.text();
})]).then(([, catalog]) => new Engine(catalog)).catch((error: unknown) => {
  console.error(error);
  throw new Error("The store did not load completely. Check your connection and try again.");
});

/** The engine explains a refusal in one sentence for the shopper. Anything else is a fault in the engine. */
function sentence(error: unknown): string {
  if (error instanceof WebAssembly.RuntimeError) {
    console.error(error);
    return "The store stopped. Reload the page to go on. Your cart is saved.";
  }
  return error instanceof Error ? error.message : String(error);
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, method, args } = event.data;
  let reply: Response;
  try {
    const engine = (await ready) as unknown as Record<string, (...a: unknown[]) => unknown>;
    reply = { id, ok: true, value: engine[method]!(...args) };
  } catch (error) {
    reply = { id, ok: false, error: sentence(error) };
  }
  self.postMessage(reply);
};
