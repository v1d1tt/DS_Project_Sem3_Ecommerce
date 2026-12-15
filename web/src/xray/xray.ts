// The last operation the engine ran, as the X-ray shows it.
import { shallowRef } from "vue";
import type { LruSlot, PathNode, Trace } from "../engine/protocol";

export type Diagram =
  | { kind: "trie"; path: PathNode[]; terms: string[]; completion: string | null; nodes: number; words: number }
  | { kind: "lru"; slots: LruSlot[]; capacity: number; touched: number | null; evicted: LruSlot | null }
  | { kind: "stacks"; done: string[]; undone: string[]; moved_to: "done" | "undone" | null; dropped: number }
  | { kind: "none" };

export interface XrayRun {
  /** What the reader did, in plain words ("Searched for “sag”"). */
  title: string;
  trace: Trace;
  /** Engine time measured in the worker, in ms. */
  ms: number;
  /** Steps the naive version needed for the same answer, when known. */
  naiveSteps?: number;
  naiveLabel?: string;
  diagram: Diagram;
}

export const lastRun = shallowRef<XrayRun | null>(null);

export function record(run: XrayRun) {
  lastRun.value = run;
}
