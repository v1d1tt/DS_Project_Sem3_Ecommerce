// Data for pages. Each route can have a loader. It runs before the page shows: in Node when the
// pages are made in advance, in the browser when the visitor moves on. The first page in the
// browser takes its data from a JSON block in the HTML, so it needs no request at all.
import { shallowRef, watch, type Ref } from "vue";
import type { RouteLocationNormalized } from "vue-router";
import type { Engine } from "../engine/api";

export interface Tools {
  engine: () => Promise<Engine>;
  json: <T>(path: string) => Promise<T>;
}
export type Loader<T = unknown> = (route: RouteLocationNormalized, tools: Tools) => Promise<T>;
export interface Head { title: string; description: string; image?: string; /** The picture that the page opens with. */ first?: string; noindex?: boolean; ld?: object[] }
export interface PageState { path: string; data: unknown }

declare module "vue-router" {
  interface RouteMeta {
    load?: Loader;
    head?: (data: never, route: RouteLocationNormalized) => Head;
    /** The query of the address changes what the page shows. Parts that depend on it have the attribute data-asks. */
    asks?: true;
    /** The page shows what this browser keeps, so it needs the engine at once. */
    shop?: true;
  }
}

/** Thrown by a loader when the thing in the address does not exist. */
export class NotFound extends Error {}

const state = shallowRef<PageState>({ path: "", data: null });
/** True while the next page is on its way for longer than a moment. */
export const waiting = shallowRef(false);
/** Why the first page did not load, in one sentence. Empty when all is well. */
export const broken = shallowRef("");

export const setPage = (path: string, data: unknown) => { state.value = { path, data }; };
export const pageData = () => state.value.data;

/**
 * The data that the loader of this page gave. The next page sets its own data a moment before it shows,
 * so a page looks only at data for the path it was opened with.
 */
export function usePage<T>(): Readonly<Ref<T>> {
  const { path, data } = state.value;
  const own = shallowRef(data as T);
  watch(state, (next) => { if (next.path === path) own.value = next.data as T; }, { flush: "sync" });
  return own;
}
