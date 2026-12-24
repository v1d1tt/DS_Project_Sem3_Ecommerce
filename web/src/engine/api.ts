// What the engine can do. The types come from Rust (types.ts); this file only names the calls.
import type { Card, Choice, Desk, Event, Listing, Query, Related, Shop, Suggestions } from "./types";

export interface EngineApi {
  browse(query: Query): Listing;
  suggest(text: string, department: string | null): Suggestions;
  related(item: number): Related;
  choices(item: number): Choice[];
  cards(items: number[]): Card[];
  popular(department: string | null, category: string | null, count: number): Card[];
  shop(): Shop;
  apply(event: Event): Shop;
  save(): string;
  load(text: string): Shop;
  desk(now: number): Desk;
}

export type Method = keyof EngineApi;
/** The same calls, each with a promise. The worker client and the prerender script both give this. */
export type Engine = { [M in Method]: (...args: Parameters<EngineApi[M]>) => Promise<ReturnType<EngineApi[M]>> };

export const METHODS: Method[] = ["browse", "suggest", "related", "choices", "cards", "popular", "shop", "apply", "save", "load", "desk"];

export interface Request { id: number; method: Method; args: unknown[] }
export type Response = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string };
