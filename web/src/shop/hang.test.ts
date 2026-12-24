import { expect, it } from "vitest";
import { cordOf } from "./hang";

const size = { w: 236, d: 236, h: 1524, g: null };

it("adds the cord that the photo cuts off, so that the drawing has the full height", () => expect(cordOf("ceiling-lights", size, 455)).toBe(1069));
it("adds nothing when the photo shows the whole lamp", () => expect(cordOf("ceiling-lights", { ...size, h: 178 }, 243)).toBe(0));
it("adds nothing to a thing that stands", () => expect(cordOf("floor-lamps", size, 455)).toBe(0));
