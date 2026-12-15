// Small helpers for "Readers also bought" and the bestsellers strip.
import type { AlsoBought, Bestsellers, Book } from "../engine/protocol";
import type { Diagram } from "../xray/xray";

/** Bestsellers shown on the shelf. */
export const BESTSELLER_COUNT = 5;

export function togetherText(times: number): string {
  return `bought together ${times} ${times === 1 ? "time" : "times"}`;
}

export function soldText(copies: number): string {
  return `${copies} ${copies === 1 ? "copy" : "copies"} sold`;
}

/** Cut a title to `max` characters, ending with an ellipsis when it was cut. */
export function shortTitle(title: string, max: number): string {
  const chars = [...title];
  return chars.length <= max ? title : chars.slice(0, max - 1).join("").trimEnd() + "…";
}

/** Places for `n` nodes on a circle, the first one at the top, going clockwise. */
export function ring(n: number, cx: number, cy: number, rx: number, ry: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const angle = (2 * Math.PI * i) / Math.max(n, 1) - Math.PI / 2;
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  });
}

/** The X-ray picture of an also-bought answer. Books the catalog does not know are skipped. */
export function neighbourhoodDiagram(result: AlsoBought, books: Book[]): Diagram {
  const chosen = new Set(result.items.map((i) => i.book));
  return {
    kind: "neighbourhood",
    centre: books[result.book]?.title ?? `book ${result.book}`,
    nodes: result.drawn.flatMap((d) => {
      const b = books[d.book];
      return b ? [{ book: d.book, title: b.title, weight: d.count, chosen: chosen.has(d.book) }] : [];
    }),
    neighbours: result.neighbours,
    orders: result.orders,
  };
}

/** Books to show, in the engine's order, dropping any the catalog does not know. */
export function booksOf(items: { book: number }[], books: Book[]): Book[] {
  return items.flatMap((i) => (books[i.book] ? [books[i.book]!] : []));
}

export function bestsellersTitle(result: Bestsellers): string {
  return `Found the top ${result.items.length} of ${result.sold_books} sold ${result.sold_books === 1 ? "book" : "books"}`;
}

export function alsoBoughtTitle(title: string): string {
  return `Looked up who bought “${title}” with other books`;
}
