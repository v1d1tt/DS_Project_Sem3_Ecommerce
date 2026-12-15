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

export interface EngineApi {
  books(): Book[];
  browse(query: string, min_cents: number, max_cents: number, sort: Sort): BrowseResult;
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
