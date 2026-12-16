// What the worker does with one request. Kept apart from worker.ts so it can be tested without WASM.
import type { EngineApi, Method, Request, Response } from "./protocol";

// Typed as Record<Method, true>: adding a method to EngineApi without listing it here fails the type check.
const ALLOWED: Record<Method, true> = {
  books: true,
  race: true,
  browse: true,
  apply: true,
  replay: true,
  sessionView: true,
  alsoBought: true,
  bestsellers: true,
  compact: true,
  catalogFingerprint: true,
};
export const ALLOWED_METHODS = Object.keys(ALLOWED) as Method[];

/** Only the engine's own API is callable; wasm-bindgen's `free` and inherited names are not. */
function isAllowed(name: unknown): name is Method {
  return typeof name === "string" && Object.hasOwn(ALLOWED, name);
}

export function handle(engine: Partial<EngineApi>, { id, method, args }: Request): Response {
  try {
    if (!isAllowed(method)) throw new Error(`unknown method ${String(method)}`);
    const fn = engine[method] as ((...a: unknown[]) => unknown) | undefined;
    if (typeof fn !== "function") throw new Error(`unknown method ${method}`);
    const start = performance.now();
    const value = fn.apply(engine, args as unknown[]);
    return { id, ok: true, value, ms: performance.now() - start };
  } catch (err) {
    return { id, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
