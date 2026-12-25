// Choices the browser remembers: units, how lists look, the visitor's own space, the size of the screen.
import { onMounted, ref, watch, type Ref } from "vue";
import type { Address, Space } from "../engine/types";

export type Units = "cm" | "in";

/** A ref with a copy in localStorage, the same in all tabs. The page starts with `first`, the same as the ready-made HTML, and reads the copy after it is mounted. */
function kept<T>(key: string, first: T): Ref<T> & { read: () => void } {
  const value = ref(structuredClone(first)) as Ref<T>;
  const name = `yardstick:${key}`;
  const read = () => {
    try {
      const text = localStorage.getItem(name);
      if (text !== null) value.value = JSON.parse(text) as T;
    } catch { /* no storage: keep the first value */ }
    // Another tab wrote or deleted the copy.
    window.addEventListener("storage", ({ key, newValue }) => {
      if (key === name || key === null) value.value = newValue === null ? structuredClone(first) : (JSON.parse(newValue) as T);
    });
    watch(value, (v) => { try { localStorage.setItem(name, JSON.stringify(v)); } catch { /* same */ } }, { deep: true });
  };
  return Object.assign(value, { read });
}

export const units = kept<Units>("units", "cm");
/** Lists of products as photos, or all at one scale. */
export const listView = kept<"photos" | "scale">("view", "photos");
export const space = kept<Space>("space", { w: null, d: null, h: null });
/** Screen dots in one real millimetre, from the bank card test. Null until the visitor measures the screen. */
export const dotsPerMm = kept<number | null>("screen", null);
/** The visitor's own height in mm, for the drawing that shows a product next to them. */
export const bodyHeight = kept<number>("height", 1700);

/** Who gets the next order. It stays on this device. */
export const buyer = kept<Address & { email: string }>("buyer", { email: "", name: "", line1: "", line2: "", city: "", region: "", postcode: "", country: "" });

/** An account of the demo sign-in. See account.ts. */
export interface Account { name: string; /** Random, so that the same password gives each account another key. */ salt: string; /** What the password gives. The password itself is not kept. */ key: string; /** The numbers of its orders. */ orders: string[] }
export const accounts = kept<Account[]>("accounts", []);
/** The name of the account that is signed in. Null for a guest. */
export const account = kept<string | null>("account", null);
/** The store manager is signed in, next to a shopper or a guest. */
export const manager = kept<boolean>("manager", false);

export const hasSpace = () => space.value.w !== null || space.value.d !== null || space.value.h !== null;

/** True when the browser's copy is read. Until then the page shows the same as the ready-made HTML. */
export const known = ref(false);
export function readPrefs() {
  for (const pref of [units, listView, space, dotsPerMm, bodyHeight, buyer, accounts, account, manager]) pref.read();
  known.value = true;
}
/** Runs `work` when the part is mounted and the browser's copy is read. On the first page that is a moment after onMounted. */
export function onPrefs(work: () => void) {
  onMounted(() => { if (known.value) work(); else watch(known, work, { once: true }); });
}
