// Runs the Rust engine (WASM) off the main thread.
import init, { Engine } from "../wasm/pkg/engine.js";
import { handle } from "./dispatch";
import type { Request, Response } from "./protocol";

const ready = init().then(() => new Engine());

self.onmessage = async (event: MessageEvent<Request>) => {
  let reply: Response;
  try {
    reply = handle(await ready, event.data);
  } catch (err) {
    reply = { id: event.data.id, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  self.postMessage(reply);
};
