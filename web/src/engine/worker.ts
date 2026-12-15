// Runs the Rust engine (WASM) off the main thread.
import init, { Engine } from "../wasm/pkg/engine.js";
import type { EngineApi, Request, Response } from "./protocol";

const ready = init().then(() => new Engine());

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, method, args } = event.data;
  let reply: Response;
  try {
    const engine = await ready;
    const fn = (engine as unknown as Record<string, (...a: unknown[]) => unknown>)[method];
    if (typeof fn !== "function") throw new Error(`unknown method ${String(method)}`);
    const start = performance.now();
    const value = fn.apply(engine, args as unknown[]) as ReturnType<EngineApi[typeof method]>;
    reply = { id, ok: true, value, ms: performance.now() - start };
  } catch (err) {
    reply = { id, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  self.postMessage(reply);
};
