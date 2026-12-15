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

export interface SearchResult {
  query: string;
  terms: string[];
  books: number[];
  completion: string | null;
  path: PathNode[];
  trace: Trace;
  naive_steps: number;
  trie_nodes: number;
  trie_words: number;
}

export interface EngineApi {
  books(): Book[];
  search(query: string): SearchResult;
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
