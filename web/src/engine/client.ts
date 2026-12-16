// The page side of the worker protocol: one promise per request.
import type { EngineApi, Method, Request, Response } from "./protocol";

export interface Port {
  postMessage(message: Request): void;
  onmessage: ((event: MessageEvent<Response>) => void) | null;
  /** Fires when the worker itself breaks (its script failed to load or threw at the top level). */
  onerror?: ((event: ErrorEvent) => void) | null;
}

export class EngineError extends Error {}

export interface Timed<T> {
  value: T;
  /** Time spent inside the engine, measured in the worker. */
  ms: number;
}

/** A Lab race at 100,000 items can take a few seconds, so it gets more time. */
const LONG_METHODS: Partial<Record<Method, number>> = { race: 120_000 };

/**
 * The worker's health: "up" until it reports an error, then "down" for good.
 * Each request is its own small machine: pending, then resolved, rejected
 * or timed out, whichever comes first; a late reply is dropped.
 */
type Health = { state: "up" } | { state: "down"; reason: string };

export function createClient(port: Port, timeoutMs = 10_000) {
  let nextId = 1;
  let health: Health = { state: "up" };
  const pending = new Map<number, { resolve: (r: Timed<unknown>) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();

  // A broken worker never answers, so fail every waiting call now instead of after its timeout,
  // and fail later calls at once. A new worker would not hold the replayed session, so a reload is the fix.
  port.onerror = (event) => {
    const reason = `the engine stopped (${event.message || "its worker did not load"}). Reload the page to start it again`;
    health = { state: "down", reason };
    for (const waiter of pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(new EngineError(reason));
    }
    pending.clear();
  };

  port.onmessage = (event) => {
    const reply = event.data;
    const waiter = pending.get(reply.id);
    if (!waiter) return; // late reply after a timeout: drop it
    pending.delete(reply.id);
    clearTimeout(waiter.timer);
    if (reply.ok) waiter.resolve({ value: reply.value, ms: reply.ms });
    else waiter.reject(new EngineError(reply.error));
  };

  function call<M extends Method>(method: M, ...args: Parameters<EngineApi[M]>): Promise<Timed<ReturnType<EngineApi[M]>>> {
    if (health.state === "down") return Promise.reject(new EngineError(health.reason));
    const id = nextId++;
    const limit = LONG_METHODS[method] ?? timeoutMs;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new EngineError(`engine did not answer ${method} in ${limit} ms`));
      }, limit);
      pending.set(id, { resolve: resolve as (r: Timed<unknown>) => void, reject, timer });
      port.postMessage({ id, method, args });
    });
  }

  return { call };
}

export type EngineClient = ReturnType<typeof createClient>;

let shared: EngineClient | undefined;

/** The app-wide client, backed by one module worker. */
export function engine(): EngineClient {
  shared ??= createClient(new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }) as unknown as Port);
  return shared;
}
