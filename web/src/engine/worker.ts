// Runs the Rust engine (WASM) off the main thread.
import init, { Engine } from "./pkg/engine.js";
import catalogUrl from "../generated/catalog.json?url";
import type { Request, Response } from "./api";

const ready = Promise.all([init(), fetch(catalogUrl).then((r) => {
  if (!r.ok) throw new Error(`${r.status} for ${catalogUrl}`);
  return r.text();
})]).then(([, catalog]) => new Engine(catalog)).catch((error: unknown) => {
  console.error(error);
  throw new Error("The store didn't load completely. Check your connection and try again.");
});

/** After a fault in the engine its later answers make no sense any more. */
let stopped = false;
/** The engine explains a refusal in one sentence for the shopper. */
function sentence(error: unknown): string {
  if (stopped || error instanceof WebAssembly.RuntimeError) {
    stopped = true;
    console.error(error);
    return "Something went wrong. Reload the page to continue. Your cart is saved.";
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
