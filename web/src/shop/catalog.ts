// The catalog, loaded once from the engine and shared by every page.
import { shallowRef } from "vue";
import { engine } from "../engine/client";
import type { Book } from "../engine/protocol";

const books = shallowRef<Book[] | null>(null);
let loading: Promise<Book[]> | null = null;

export function loadCatalog(): Promise<Book[]> {
  loading ??= engine()
    .call("books")
    .then(({ value }) => (books.value = value))
    .catch((err: unknown) => {
      loading = null; // let the next caller retry
      throw err;
    });
  return loading;
}

export function useCatalog() {
  return { books, load: loadCatalog };
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatPrice = (cents: number) => money.format(cents / 100);

/** A short catalogue code per culture, used in call numbers on covers. */
export function cultureCode(culture: string): string {
  const fixed: Record<string, string> = {
    "Medieval European": "MED", "Native American": "NAM", "Anglo-Saxon": "ANS", Mesoamerican: "MSA",
  };
  return fixed[culture] ?? culture.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
}

/** Hue for a culture, spread around the wheel and stable across builds. */
export function cultureHue(culture: string): number {
  let h = 2166136261;
  for (const ch of culture) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 36) * 10;
}
