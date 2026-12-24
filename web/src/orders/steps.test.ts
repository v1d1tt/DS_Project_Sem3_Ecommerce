import { describe, expect, it } from "vitest";
import type { Order, Step } from "../engine/types";
import { isOpen, sentenceOf, STEP_NAMES } from "./steps";

const day = (date: number) => Date.UTC(2026, 11, date, 12);
const order = (step: Step, promise: [number, number] = [day(28), day(30)], steps: Order["steps"] = []) => ({ step, promise, steps, at: day(24) }) as Order;

describe("the sentence of an order", () => {
  it.each(["placed", "packed", "sent"] as const)("gives both promised days while the order is %s", (step) =>
    expect(sentenceOf(order(step))).toBe("Arrives Mon,\u00a0Dec\u00a028 to Wed,\u00a0Dec\u00a030"));
  it("gives one day when both promised days are the same", () => expect(sentenceOf(order("placed", [day(28), day(28)]))).toBe("Arrives Mon,\u00a0Dec\u00a028"));
  it("gives the day of the latest delivery step", () =>
    expect(sentenceOf(order("delivered", undefined, [{ step: "placed", at: day(24) }, { step: "delivered", at: day(29) }]))).toBe("Delivered on December 29, 2026"));
  it("has its own sentence for every other step", () =>
    expect((["arriving", "cancelled", "return-asked", "returned"] as const).map((s) => sentenceOf(order(s)))).toEqual([
      "Arrives today", "Cancelled. Nothing was charged", "Return started. Send it with the label from the email", "Returned. The money is on its way back",
    ]));
  it("calls an order open until it is delivered or stopped", () =>
    expect((Object.keys(STEP_NAMES) as Step[]).filter((s) => isOpen(order(s)))).toEqual(["placed", "packed", "sent", "arriving"]));
});
