import { describe, expect, it, vi } from "vitest";
import { createClient, EngineError, type Port } from "./client";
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
    const client = createClient(fakePort((r) => ({ id: r.id, ok: true, value: { books: 3, cultures: 2 }, ms: 0.5 })));
    await expect(client.call("stats")).resolves.toEqual({ value: { books: 3, cultures: 2 }, ms: 0.5 });
  });

  it("turns an engine error into a rejected promise", async () => {
    const client = createClient(fakePort((r) => ({ id: r.id, ok: false, error: "broken" })));
    await expect(client.call("stats")).rejects.toThrow(EngineError);
  });

  it("times out when the worker never answers", async () => {
    vi.useFakeTimers();
    const client = createClient(fakePort(() => undefined), 50);
    const p = client.call("stats");
    vi.advanceTimersByTime(60);
    await expect(p).rejects.toThrow("did not answer stats");
    vi.useRealTimers();
  });

  it("matches replies to requests by id when they arrive out of order", async () => {
    const held: Request[] = [];
    const port = fakePort((r) => {
      held.push(r);
      return undefined;
    });
    const client = createClient(port);
    const a = client.call("stats");
    const b = client.call("stats");
    const [ra, rb] = held as [Request, Request];
    port.onmessage?.({ data: { id: rb.id, ok: true, value: "second", ms: 0 } } as MessageEvent<Response>);
    port.onmessage?.({ data: { id: ra.id, ok: true, value: "first", ms: 0 } } as MessageEvent<Response>);
    expect((await a).value).toBe("first");
    expect((await b).value).toBe("second");
  });
});
