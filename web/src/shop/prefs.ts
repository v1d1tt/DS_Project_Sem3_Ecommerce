// Choices the browser remembers: units, the visitor's own space, the size of the screen.
import { ref, watch, type Ref } from "vue";
import type { Space } from "../engine/types";

export type Units = "cm" | "in";

/** A ref with a copy in localStorage. The page starts with `first`, the same as the ready-made HTML, and reads the copy after it is mounted. */
function kept<T>(key: string, first: T): Ref<T> & { read: () => void } {
  const value = ref(first) as Ref<T>;
  const name = `yardstick:${key}`;
  const read = () => {
    try {
      const text = localStorage.getItem(name);
      if (text !== null) value.value = JSON.parse(text) as T;
    } catch { /* no storage: keep the first value */ }
    watch(value, (v) => { try { localStorage.setItem(name, JSON.stringify(v)); } catch { /* same */ } }, { deep: true });
  };
  return Object.assign(value, { read });
}

export const units = kept<Units>("units", "cm");
export const space = kept<Space>("space", { w: null, d: null, h: null });
/** Screen dots in one real millimetre, from the bank card test. Null until the visitor measures the screen. */
export const dotsPerMm = kept<number | null>("screen", null);
/** The visitor's own height in mm, for the drawing that shows a product next to them. */
export const bodyHeight = kept<number>("height", 1700);

export const hasSpace = () => space.value.w !== null || space.value.d !== null || space.value.h !== null;

export function readPrefs() {
  for (const pref of [units, space, dotsPerMm, bodyHeight]) pref.read();
}
