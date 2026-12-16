import { describe, expect, it, vi } from "vitest";
import { createClient, createOwnedClient, EngineError, type Port } from "./client";
import type { Request, Response } from "./protocol";

function fakePort(answer: (r: Request) => Response | undefined): Port {
  const port: Port = {
    onmessage: null,
    postMessage(message) {
      const reply = answer(message);
      if (reply) queueMicrotask(() => port.onmessage?.({ data: reply } as MessageEvent<Response>));
    },
  };
  return port;
}

describe("engine client", () => {
  it("resolves a reply with its value and engine time", async () => {
    const client = createClient(fakePort((r) => ({ id: r.id, ok: true, value: [], ms: 0.5 })));
    await expect(client.call("books")).resolves.toEqual({ value: [], ms: 0.5 });
  });

  it("turns an engine error into a rejected promise", async () => {
    const client = createClient(fakePort((r) => ({ id: r.id, ok: false, error: "broken" })));
    await expect(client.call("books")).rejects.toThrow(EngineError);
  });

  it("times out when the worker never answers", async () => {
    vi.useFakeTimers();
    const client = createClient(fakePort(() => undefined), 50);
    const p = client.call("books");
    vi.advanceTimersByTime(60);
    await expect(p).rejects.toThrow("did not answer books");
    vi.useRealTimers();
  });

  it("gives a Lab race more time than other calls", async () => {
    vi.useFakeTimers();
    const client = createClient(fakePort(() => undefined), 50);
    const settled = vi.fn();
    const race = client.call("race", "lru", 100000);
    race.then(settled, settled);
    vi.advanceTimersByTime(60_000);
    await Promise.resolve();
    expect(settled).not.toHaveBeenCalled();
    vi.advanceTimersByTime(61_000);
    await expect(race).rejects.toThrow("did not answer race");
    vi.useRealTimers();
  });

  it("fails every waiting call at once when the worker breaks, and every later call too", async () => {
    vi.useFakeTimers();
    const port = fakePort(() => undefined);
    const client = createClient(port, 10_000);
    const settled = vi.fn();
    const waiting = client.call("books");
    waiting.catch(settled);
    port.onerror?.({ message: "script failed" } as ErrorEvent);
    await Promise.resolve();
    expect(settled).toHaveBeenCalledWith(expect.any(EngineError)); // no 10 s wait
    await expect(waiting).rejects.toThrow("the engine stopped (script failed)");
    await expect(client.call("books")).rejects.toThrow("Reload the page");
    vi.useRealTimers();
  });

  it("fails every waiting call at once when a reply cannot be read", async () => {
    const port = fakePort(() => undefined);
    const client = createClient(port, 10_000);
    const waiting = client.call("books");
    port.onmessageerror?.({} as MessageEvent);
    await expect(waiting).rejects.toThrow("could not read");
    await expect(client.call("books")).rejects.toThrow("Reload the page");
  });

  it("close stops the worker and fails waiting calls", async () => {
    const terminate = vi.fn();
    const port = { ...fakePort(() => undefined), terminate } as Port;
    const client = createClient(port, 10_000);
    const waiting = client.call("race", "lru", 1000);
    client.close();
    expect(terminate).toHaveBeenCalledOnce();
    await expect(waiting).rejects.toThrow("closed");
    await expect(client.call("books")).rejects.toThrow("closed");
  });

  it("matches replies to requests by id when they arrive out of order", async () => {
    const held: Request[] = [];
    const port = fakePort((r) => {
      held.push(r);
      return undefined;
    });
    const client = createClient(port);
    const a = client.call("books");
    const b = client.call("books");
    const [ra, rb] = held as [Request, Request];
    port.onmessage?.({ data: { id: rb.id, ok: true, value: "second", ms: 0 } } as MessageEvent<Response>);
    port.onmessage?.({ data: { id: ra.id, ok: true, value: "first", ms: 0 } } as MessageEvent<Response>);
    expect((await a).value).toBe("first");
    expect((await b).value).toBe("second");
  });
});

describe("an owned client (the Lab's own worker)", () => {
  it("starts no worker until it is used, and one worker per use until closed", () => {
    const start = vi.fn(() => fakePort(() => undefined));
    const owned = createOwnedClient(start);
    expect(start).not.toHaveBeenCalled();
    expect(owned.get()).toBe(owned.get());
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("a race waiting in the owned worker does not hold up the shared one", async () => {
    const shared = createClient(fakePort((r) => ({ id: r.id, ok: true, value: "shop", ms: 0 })));
    const owned = createOwnedClient(() => fakePort(() => undefined)); // never answers: a long race
    void owned.get().call("race", "lru", 100000).catch(() => {});
    await expect(shared.call("books")).resolves.toMatchObject({ value: "shop" });
  });

  it("close terminates the worker, and the next use starts a new one", () => {
    const terminate = vi.fn();
    const start = vi.fn(() => ({ ...fakePort(() => undefined), terminate }) as Port);
    const owned = createOwnedClient(start);
    owned.get();
    owned.close();
    expect(terminate).toHaveBeenCalledOnce();
    owned.get();
    expect(start).toHaveBeenCalledTimes(2);
    owned.close();
    owned.close(); // closing twice is fine
    expect(terminate).toHaveBeenCalledTimes(2);
  });
});
