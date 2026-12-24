import { expect, test, vi } from "vitest";
import { around, swipe } from "./photos";

const finger = (clientX: number, clientY: number, more: Partial<PointerEvent> = {}) => ({ clientX, clientY, pointerType: "touch", isPrimary: true, ...more }) as PointerEvent;

/** What a finger that moves this far does. */
function move(x: number, y: number, more: Partial<PointerEvent> = {}) {
  const go = vi.fn();
  const on = swipe(go);
  on.pointerdown(finger(200, 300, more));
  on.pointerup(finger(200 + x, 300 + y, more));
  return go.mock.calls.flat();
}

test("a swipe to the left goes on, one to the right goes back", () => {
  expect(move(-80, 0)).toEqual([1]);
  expect(move(80, 30)).toEqual([-1]);
});

test("a short, steep or mouse movement is no swipe", () => {
  expect(move(-40, 0)).toEqual([]);
  expect(move(-80, 41)).toEqual([]);
  expect(move(0, -200)).toEqual([]);
  expect(move(-80, 0, { pointerType: "mouse" })).toEqual([]);
  expect(move(-80, 0, { isPrimary: false })).toEqual([]);
});

test("a finger that the browser takes for scrolling is no swipe", () => {
  const go = vi.fn();
  const on = swipe(go);
  on.pointerdown(finger(200, 300));
  on.pointercancel();
  on.pointerup(finger(100, 300));
  expect(go).not.toHaveBeenCalled();
});

test("next and previous go round", () => {
  expect(around(0, 1, 5)).toBe(1);
  expect(around(4, 1, 5)).toBe(0);
  expect(around(0, -1, 5)).toBe(4);
  expect(around(0, 1, 1)).toBe(0);
});
