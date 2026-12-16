// The last operation the engine ran, as the X-ray shows it.
import { shallowRef } from "vue";
import type { HeapSlot, LruSlot, PathNode, PrunedTree, Trace } from "../engine/protocol";

/** A book next to the centre of the neighbourhood: how often it was bought with it, and whether the page shows it. */
export interface Neighbour {
  book: number;
  title: string;
  weight: number;
  chosen: boolean;
}

export type Diagram =
  | { kind: "trie"; path: PathNode[]; terms: string[]; completion: string | null; nodes: number; words: number }
  | { kind: "lru"; slots: LruSlot[]; capacity: number; touched: number | null; evicted: LruSlot | null }
  | { kind: "stacks"; done: string[]; undone: string[]; moved_to: "done" | "undone" | null; dropped: number }
  | { kind: "heap"; slots: HeapSlot[]; served: string[]; path: number[]; direction: "up" | "down" }
  | { kind: "neighbourhood"; centre: string; nodes: Neighbour[]; neighbours: number; orders: number }
  | { kind: "tree"; tree: PrunedTree; inRange: number; range: string }
  | { kind: "none" };

export interface XrayRun {
  /** What the reader did, in plain words ("Searched for “sag”"). */
  title: string;
  trace: Trace;
  /** Step count when the run is too big to keep a step list (a Lab race). */
  stepCount?: number;
  /** Time the worker spent on the call, in ms. It includes turning the result into JS values. */
  ms: number;
  /** Steps the naive version needed for the same answer, when known. */
  naiveSteps?: number;
  naiveLabel?: string;
  diagram: Diagram;
  /** A second trace from the same action (the trie walk that came before the price tree). */
  also?: { label: string; trace: Trace };
}

/** Steps the run took: the kept steps, or the count a Lab race reports. */
export function stepsOf(run: XrayRun): number {
  return run.stepCount ?? run.trace.steps.length;
}

export const lastRun = shallowRef<XrayRun | null>(null);

export function record(run: XrayRun) {
  lastRun.value = run;
}
