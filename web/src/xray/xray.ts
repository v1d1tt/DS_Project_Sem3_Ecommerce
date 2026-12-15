// The last operation the engine ran, as the X-ray shows it.
import { shallowRef } from "vue";
import type { PathNode, Trace } from "../engine/protocol";

export type Diagram =
  | { kind: "trie"; path: PathNode[]; terms: string[]; completion: string | null; nodes: number; words: number }
  | { kind: "none" };

export interface XrayRun {
  /** What the reader did, in plain words ("Searched for “sag”"). */
  title: string;
  trace: Trace;
  /** Step count when the run is too big to keep a step list (a Lab race). */
  stepCount?: number;
  /** Engine time measured in the worker, in ms. */
  ms: number;
  /** Steps the naive version needed for the same answer, when known. */
  naiveSteps?: number;
  naiveLabel?: string;
  diagram: Diagram;
}

/** Steps the run took: the kept steps, or the count a Lab race reports. */
export function stepsOf(run: XrayRun): number {
  return run.stepCount ?? run.trace.steps.length;
}

export const lastRun = shallowRef<XrayRun | null>(null);

export function record(run: XrayRun) {
  lastRun.value = run;
}
