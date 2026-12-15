// The messages between the page and the engine worker.
// Every engine method is listed once in EngineApi; the client and the worker
// are both typed from it, so a renamed method fails the type check on both sides.
// The shapes mirror the Rust structs serialized by engine-wasm.

export type Format = "paperback" | "hardback" | "cloth";

export interface Book {
  index: number;
  id: string;
  title: string;
  author: string;
  translator: string | null;
  culture: string;
  kind: string;
  era: string;
  edition_year: number;
  blurb: string;
  tags: string[];
  price_cents: number;
  format: Format;
  pages: number;
}

export interface Step {
  node: number;
  action: string;
  label: string;
}

export interface Trace {
  structure: string;
  operation: string;
  steps: Step[];
}

export interface PathNode {
  node: number;
  ch: string | null;
  children: number;
}

export type Sort = "relevance" | "title" | "price_asc" | "price_desc";

/** One node of the pruned price tree the X-ray draws. */
export interface PrunedNode {
  id: number;
  price_cents: number;
  book: number;
  left: number | null;
  right: number | null;
  depth: number;
  /** Keys below this node that were cut from the picture. */
  hidden: number;
  /** Order of the first step that touched the node; null if never reached. */
  touch: number | null;
  /** True when the node's key was part of the answer. */
  found: boolean;
}

export interface PrunedTree {
  root: number | null;
  nodes: PrunedNode[];
  total: number;
  height: number;
}

export interface BrowseResult {
  query: string;
  terms: string[];
  sort: Sort;
  /** Matching book indices in the order to show. */
  books: number[];
  completion: string | null;
  path: PathNode[];
  trie_nodes: number;
  trie_words: number;
  trie_trace: Trace;
  trie_naive_steps: number;
  /** True when the price tree ran (a price sort or a narrowed range). */
  price_active: boolean;
  tree_trace: Trace;
  naive_steps: number;
  min_cents: number;
  max_cents: number;
  shop_min_cents: number;
  shop_max_cents: number;
  /** Position from 1 of the first book in range, cheapest first. */
  cheapest_rank: number;
  dearest_rank: number;
  /** Books in the whole shop inside the range, whatever the query. */
  in_range: number;
  tree: PrunedTree;
}

/** One thing the visitor did. `v` is the event format version (ADR 0002). */
export type SessionEvent =
  | { type: "viewed"; v: 1; book: number }
  | { type: "cart_add"; v: 1; book: number; qty: number }
  | { type: "cart_set_qty"; v: 1; book: number; qty: number }
  | { type: "cart_remove"; v: 1; book: number }
  | { type: "undo"; v: 1 }
  | { type: "redo"; v: 1 };

export interface CartLine {
  book: number;
  qty: number;
  unit_cents: number;
  line_cents: number;
}

export interface LruSlot {
  book: number;
  label: string;
}

export type SessionDiagram =
  | { kind: "lru"; slots: LruSlot[]; capacity: number; touched: number | null; evicted: LruSlot | null }
  | { kind: "stacks"; done: string[]; undone: string[]; moved_to: "done" | "undone" | null; dropped: number };

export interface SessionView {
  cart: CartLine[];
  item_count: number;
  subtotal_cents: number;
  /** Book indices, most recent first. */
  recent: number[];
  can_undo: boolean;
  can_redo: boolean;
  undo_label: string | null;
  redo_label: string | null;
  trace: Trace;
  diagram: SessionDiagram;
}

export interface ReplayReport {
  applied: number;
  skipped: number;
  view: SessionView;
}

// The Lab: one structure against its naive version (engine/src/lab.rs).
export type RaceKind = "trie_prefix" | "price_range" | "lru" | "undo" | "order_queue" | "bought_together" | "top_k";
export type RaceSize = 1000 | 10000 | 100000;

export interface RaceSide {
  steps: number;
  /** Time spent on the batch, in ms, measured in the worker. */
  ms: number;
}

export interface RaceResult {
  kind: RaceKind;
  n: number;
  ops: number;
  ours: RaceSide;
  naive: RaceSide;
  explanation: string;
  same_answer: boolean;
}

export interface EngineApi {
  books(): Book[];
  race(kind: RaceKind, n: number): RaceResult;
  browse(query: string, min_cents: number, max_cents: number, sort: Sort): BrowseResult;
  apply(event: SessionEvent): SessionView;
  replay(events: SessionEvent[]): ReplayReport;
  sessionView(): SessionView;
}

export type Method = keyof EngineApi;

export interface Request<M extends Method = Method> {
  id: number;
  method: M;
  args: Parameters<EngineApi[M]>;
}

export type Response =
  | { id: number; ok: true; value: unknown; ms: number }
  | { id: number; ok: false; error: string };
