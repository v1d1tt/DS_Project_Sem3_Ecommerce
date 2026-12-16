// The page side of the worker protocol: one promise per request.
import type { EngineApi, Method, Request, Response } from "./protocol";

export interface Port {
  postMessage(message: Request): void;
  onmessage: ((event: MessageEvent<Response>) => void) | null;
  /** Fires when the worker itself breaks (its script failed to load or threw at the top level). */
  onerror?: ((event: ErrorEvent) => void) | null;
  /** Fires when a reply cannot be read, so the call it answers would wait for its timeout. */
  onmessageerror?: ((event: MessageEvent) => void) | null;
  /** Stops the worker for good. A real Worker has it; a test port may not. */
  terminate?(): void;
}

export class EngineError extends Error {}

export interface Timed<T> {
  value: T;
  /** Time the worker spent on the call, in ms. It includes turning the result into JS values, so it is a little more than the engine alone. */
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
  function fail(reason: string) {
    health = { state: "down", reason };
    for (const waiter of pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(new EngineError(reason));
    }
    pending.clear();
  }
  port.onerror = (event) => fail(`the engine stopped (${event.message || "its worker did not load"}). Reload the page to start it again`);
  // A reply that cannot be read does not say which call it was for, so treat the worker as broken.
  port.onmessageerror = () => fail("the engine sent a reply the page could not read. Reload the page to start it again");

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

  /** Stop the worker and fail every waiting call. Later calls fail at once. */
  function close() {
    port.terminate?.();
    fail("the engine was closed");
  }

  return { call, close };
}

export type EngineClient = ReturnType<typeof createClient>;

const spawn = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }) as unknown as Port;

let shared: EngineClient | undefined;

/** The app-wide client, backed by one module worker. The shop uses it and the replayed session lives in it. */
export function engine(): EngineClient {
  shared ??= createClient(spawn());
  return shared;
}

/**
 * A client with a worker of its own, made on first use and stopped by `close()`.
 * After a close, the next `get()` starts a new worker.
 */
export function createOwnedClient(start: () => Port) {
  let current: EngineClient | undefined;
  return {
    get(): EngineClient {
      current ??= createClient(start());
      return current;
    },
    close() {
      current?.close();
      current = undefined;
    },
  };
}

// The Lab races take seconds at 100,000 items. They run in their own worker so a shop call never waits behind one.
const lab = createOwnedClient(spawn);
export const labEngine = lab.get;
export const closeLabEngine = lab.close;
