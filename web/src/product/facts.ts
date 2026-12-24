// Answers about one product that need no engine: does it fit, when does it arrive.
import type { Photo, Size, Space } from "../engine/types";
import type { Side } from "../shop/product";
import { store } from "../shop/catalogue";
import { longest, workingDay } from "../shop/format";

export const SIDE_NAMES: Record<Side, string> = { w: "Width", d: "Depth", h: "Height" };

export interface Fit { fits: boolean; turned: boolean; /** The side with the least room, and how much. Negative when it is too long. */ side: Side; mm: number }

/** Tries a thing in a space as it is and, when it `turns`, sideways. The better of the two counts. The engine has the same rule. */
export function fitIn(size: Size, space: Space, turns: boolean): Fit | null {
  const tight = (w: number, d: number, turned: boolean): Fit | null => {
    const rooms = ([["w", space.w, w], ["d", space.d, d], ["h", space.h, size.h]] as const).filter(([, room]) => room !== null);
    if (!rooms.length) return null;
    const [side, room, own] = rooms.reduce((a, b) => (b[1]! - b[2] < a[1]! - a[2] ? b : a));
    return { fits: room! >= own, turned, side, mm: room! - own };
  };
  const straight = tight(size.w, size.d, false);
  const turned = turns ? tight(size.d, size.w, true) : null;
  return straight && turned && !straight.fits && turned.fits ? turned : straight;
}

/**
 * The main photo for another size of the same product. All sizes share one photo, so only its real width changes.
 * A photo that is much narrower than the product shows it folded or rolled up. That looks the same in each size.
 */
export function photoFor(photo: Photo, sides: { across: Side | null; up: Side | null }, base: Size, own: Size): Photo {
  if (!photo.mm) return photo;
  const side = sides.across ?? sides.up;
  const part = side ? own[side] / base[side] : photo.mm < longest(base) / 2 ? 1 : longest(own) / longest(base);
  return { ...photo, mm: photo.mm * part };
}

/** The ratings of a product with the visitor's own stars, when there are any. `given` counts 1 to 5 stars. The average has one decimal. */
export function ratingsOf(given: number[], own = 0) {
  const counts = given.map((n, i) => n + (own === i + 1 ? 1 : 0));
  const all = counts.reduce((a, b) => a + b, 0);
  return { counts, all, average: all ? Math.round((counts.reduce((sum, n, i) => sum + n * (i + 1), 0) / all) * 10) / 10 : 0 };
}

/** Needs two people: a heavy thing, or a long and wide one that is not light. The engine has the same rule. */
function isLarge({ w, d, h, g }: Size) {
  const { large } = store.delivery;
  const [short, middle, long] = [w, d, h].sort((a, b) => a - b) as [number, number, number];
  const wide = long > large.side && middle > large.middle;
  return g === null ? wide && short > large.thick : g > large.g || (wide && g >= large.side_g);
}
/** The usual delivery for one product. */
export function deliveryOf(size: Size, price: number) {
  const option = store.delivery.options.find((o) => o.for === (isLarge(size) ? "large" : "parcel"))!;
  return { option, free: option.freeFrom !== null && price >= option.freeFrom };
}
export const arrival = (now: number, days: [number, number]) => [workingDay(now, days[0]), workingDay(now, days[1])] as const;
