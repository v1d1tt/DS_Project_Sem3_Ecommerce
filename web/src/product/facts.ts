// Answers about one product that need no engine: does it fit, when does it arrive.
import type { Size, Space } from "../engine/types";
import type { Side } from "../shop/product";
import { store } from "../shop/catalogue";
import { workingDay } from "../shop/format";

export const SIDE_NAMES: Record<Side, string> = { w: "Width", d: "Depth", h: "Height" };

export interface Fit { fits: boolean; turned: boolean; /** The side with the least room, and how much. Negative when it is too long. */ side: Side; mm: number }

/** Tries a thing in a space as it is and turned by a quarter on the floor. The better of the two counts. */
export function fitIn(size: Size, space: Space): Fit | null {
  const tight = (w: number, d: number, turned: boolean): Fit | null => {
    const rooms = ([["w", space.w, w], ["d", space.d, d], ["h", space.h, size.h]] as const).filter(([, room]) => room !== null);
    if (!rooms.length) return null;
    const [side, room, own] = rooms.reduce((a, b) => (b[1]! - b[2] < a[1]! - a[2] ? b : a));
    return { fits: room! >= own, turned, side, mm: room! - own };
  };
  const straight = tight(size.w, size.d, false);
  const turned = tight(size.d, size.w, true);
  return straight && turned && !straight.fits && turned.fits ? turned : straight;
}

/** The usual delivery for one product. Large and heavy things come with two people. */
export function deliveryOf(size: Size, price: number) {
  const { large, options } = store.delivery;
  const big = Math.max(size.w, size.d, size.h) > large.side * 10 || (size.g ?? 0) > large.kg * 1000;
  const option = options.find((o) => o.for === (big ? "large" : "parcel"))!;
  return { option, free: option.freeFrom !== null && price >= option.freeFrom * 100 };
}
export const arrival = (now: number, days: [number, number]) => [workingDay(now, days[0]), workingDay(now, days[1])] as const;
