/* tslint:disable */
/* eslint-disable */

/**
 * The store.
 */
export class Engine {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * An `Event` to the `Shop` after it.
     */
    apply(event: any): any;
    /**
     * `Query` to `Listing`.
     */
    browse(query: any): any;
    /**
     * Item numbers to `Card[]`; unknown numbers are left out.
     */
    cards(items: any): any;
    /**
     * The `Desk` at this time, in milliseconds since 1970.
     */
    desk(now: number): any;
    /**
     * A saved text to the `Shop` in it.
     */
    load(text: string): any;
    /**
     * Open the store with the text of the catalogue file.
     */
    constructor(catalog_json: string);
    /**
     * The best sellers as `Card[]`.
     */
    popular(department: string | null | undefined, category: string | null | undefined, count: number): any;
    /**
     * An item number to `Related`.
     */
    related(item: number): any;
    /**
     * The visitor as text, to keep in the browser.
     */
    save(): string;
    /**
     * Everything that belongs to the visitor: `Shop`.
     */
    shop(): any;
    /**
     * The text so far to `Suggestions`.
     */
    suggest(text: string, department?: string | null): any;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_engine_free: (a: number, b: number) => void;
    readonly engine_apply: (a: number, b: number, c: any) => void;
    readonly engine_browse: (a: number, b: number, c: any) => void;
    readonly engine_cards: (a: number, b: number, c: any) => void;
    readonly engine_desk: (a: number, b: number, c: number) => void;
    readonly engine_load: (a: number, b: number, c: number, d: number) => void;
    readonly engine_new: (a: number, b: number, c: number) => void;
    readonly engine_popular: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly engine_related: (a: number, b: number, c: number) => void;
    readonly engine_save: (a: number, b: number) => void;
    readonly engine_shop: (a: number, b: number) => void;
    readonly engine_suggest: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export4: (a: number) => void;
    readonly __wbindgen_export5: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export6: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
