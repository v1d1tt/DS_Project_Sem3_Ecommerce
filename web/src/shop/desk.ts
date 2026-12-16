// Small helpers for the order desk page.

/** Most simulated shoppers one click can add. The engine checks the same limit. */
export const MAX_SHOPPERS = 20;

/** Most orders the served stack keeps (MAX_SERVED in engine/src/orders.rs); older ones cannot be put back. */
export const SERVED_KEPT = 100;

export type CountResult = { ok: true; count: number } | { ok: false; message: string };

/** Read the "how many shoppers" field. Anything but a whole number from 1 to 20 is refused with a message. */
export function parseCount(text: string): CountResult {
  const t = text.trim();
  const n = Number(t);
  if (!/^\d+$/.test(t) || n < 1 || n > MAX_SHOPPERS) {
    return { ok: false, message: `Use a whole number from 1 to ${MAX_SHOPPERS}.` };
  }
  return { ok: true, count: n };
}

/** A new seed for the shopper generator. The engine stores it in the event, so a reload makes the same orders. */
export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}
