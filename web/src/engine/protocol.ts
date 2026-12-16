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
  | { type: "redo"; v: 1 }
  | { type: "checkout"; v: 1; express: boolean }
  | { type: "serve"; v: 1 }
  | { type: "unserve"; v: 1 }
  | { type: "simulate"; v: 1; seed: number; count: number };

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

export interface HeapSlot {
  seq: number;
  label: string;
  express: boolean;
}

export interface OrderLine {
  book: number;
  qty: number;
}

/** An order as the desk shows it. `label` is "You" or "Simulated shopper N". */
export interface OrderView {
  seq: number;
  label: string;
  source: "visitor" | "simulated";
  express: boolean;
  total_cents: number;
  item_count: number;
  lines: OrderLine[];
}

export type SessionDiagram =
  | { kind: "lru"; slots: LruSlot[]; capacity: number; touched: number | null; evicted: LruSlot | null }
  | { kind: "stacks"; done: string[]; undone: string[]; moved_to: "done" | "undone" | null; dropped: number }
  | { kind: "heap"; slots: HeapSlot[]; served: string[]; path: number[]; direction: "up" | "down" };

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
  /** Waiting orders in serve order: express first, then oldest first. */
  waiting: OrderView[];
  /** Served orders, newest first. */
  served: OrderView[];
  /** The number the next order gets; the last one placed is one less. */
  next_order: number;
  /** Steps a sorted list would have needed for the last desk operation. */
  naive_steps: number;
  trace: Trace;
  diagram: SessionDiagram;
}

export interface ReplayReport {
  applied: number;
  /** Entries that were not events, or events the engine refused. */
  skipped: number;
  view: SessionView;
}

/** A short log that rebuilds the session, and the view after the engine replayed it. */
export interface Compacted {
  events: SessionEvent[];
  view: SessionView;
}

/** A book and a count: times bought with another book, or copies sold. */
export interface Counted {
  book: number;
  count: number;
}

export interface AlsoBought {
  book: number;
  /** Up to 4 books, most often bought together first (ties by title). */
  items: Counted[];
  /** Up to 8 neighbours in the same order, for the X-ray. */
  drawn: Counted[];
  /** Every book that shares an order with this one. */
  neighbours: number;
  orders: number;
  trace: Trace;
  /** Steps counting pairs over every order would need. */
  naive_steps: number;
}

export interface Bestsellers {
  k: number;
  /** Most copies sold first (ties by title); only books that sold. */
  items: Counted[];
  sold_books: number;
  orders: number;
  trace: Trace;
  /** Steps a full sort of every sold book would need. */
  naive_steps: number;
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
  /** The saved log as read from IndexedDB; the engine checks every entry. */
  replay(events: unknown[]): ReplayReport;
  compact(): Compacted;
  catalogFingerprint(): string;
  sessionView(): SessionView;
  alsoBought(book: number): AlsoBought;
  bestsellers(k: number): Bestsellers;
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
