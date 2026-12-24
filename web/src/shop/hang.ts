// Lamps that hang from a ceiling. Their height counts the cord, which a photo often cuts off.
import type { Size } from "../engine/types";

export const hangs = (category: string) => category === "ceiling-lights";
/** The part of the cord in mm that the photo does not show. `high` is the height of the photo in mm. */
export const cordOf = (category: string, size: Size, high: number) => (hangs(category) ? Math.max(0, size.h - high) : 0);
