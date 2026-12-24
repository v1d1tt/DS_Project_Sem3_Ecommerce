// An engine of its own for the samples. What they put in a cart does not reach the shop of the developer.
import { createClient, type Port } from "../engine/client";

export const engine = createClient(new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" }) as unknown as Port);
