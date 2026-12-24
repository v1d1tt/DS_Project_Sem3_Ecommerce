// The page side of the worker: one promise for each call.
import { METHODS, type Engine, type Method, type Request, type Response } from "./api";

export interface Port {
  postMessage(message: Request): void;
  onmessage: ((event: MessageEvent<Response>) => void) | null;
  /** Fires when the worker itself breaks: its script did not load, or it threw at the top level. */
  onerror?: ((event: ErrorEvent) => void) | null;
  /** Fires when a reply cannot be read, so the call it answers would wait for its timeout. */
  onmessageerror?: ((event: MessageEvent) => void) | null;
}

/** The engine refused a call. The message is written for the shopper. */
export class EngineError extends Error {}

/**
 * The worker is "up" until it reports an error, then "down" for good.
 * Each call is pending, then answered, refused or timed out, whichever comes first. A late reply is dropped.
 */
type Health = { state: "up" } | { state: "down"; reason: string };

/** The first answer comes after the engine and the catalogue are loaded. On a slow line that takes longer than any question. */
export function createClient(port: Port, timeoutMs = 15_000, startMs = 60_000): Engine {
  let nextId = 1;
  let answered = false;
  let health: Health = { state: "up" };
  const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();

  // A broken worker never answers: fail every waiting call now, and later calls at once.
  function fail(reason: string) {
    health = { state: "down", reason };
    for (const w of waiting.values()) {
      clearTimeout(w.timer);
      w.reject(new EngineError(reason));
    }
    waiting.clear();
  }
  port.onerror = () => fail("The store did not load completely. Check your connection and try again.");
  port.onmessageerror = () => fail("The store stopped. Reload the page to go on. Your cart is saved.");
  port.onmessage = ({ data }) => {
    answered = true;
    const w = waiting.get(data.id);
    if (!w) return;
    waiting.delete(data.id);
    clearTimeout(w.timer);
    if (data.ok) w.resolve(data.value);
    else w.reject(new EngineError(data.error));
  };

  const call = (method: Method, args: unknown[]) => {
    if (health.state === "down") return Promise.reject(new EngineError(health.reason));
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new EngineError("The store takes too long to answer. Try again."));
      }, answered ? timeoutMs : startMs);
      waiting.set(id, { resolve, reject, timer });
      port.postMessage({ id, method, args });
    });
  };
  return Object.fromEntries(METHODS.map((m) => [m, (...args: unknown[]) => call(m, args)])) as unknown as Engine;
}
