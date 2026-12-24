// Going through the photos of one product, with a button, a key or a finger.

/** The photo `by` steps from this one. After the last one comes the first one. */
export const around = (at: number, by: number, count: number) => (((at + by) % count) + count) % count;

/** Handlers for `v-on`: a sideways swipe of one finger goes to the next photo (1) or the one before (-1). */
export function swipe(go: (by: 1 | -1) => void) {
  let from: PointerEvent | null = null;
  return {
    pointerdown(e: PointerEvent) { from = e.pointerType !== "mouse" && e.isPrimary ? e : null; },
    pointerup(e: PointerEvent) {
      if (!from) return;
      const x = e.clientX - from.clientX;
      const y = e.clientY - from.clientY;
      from = null;
      if (Math.abs(x) > 40 && Math.abs(x) >= 2 * Math.abs(y)) go(x < 0 ? 1 : -1);
    },
    // The browser took the finger: it scrolls the page or zooms it.
    pointercancel() { from = null; },
  };
}
