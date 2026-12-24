import { expect, it, vi } from "vitest";
import { useAgain } from "./again";

const push = vi.hoisted(() => vi.fn(async () => undefined));
const act = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("../shop/say", () => ({ act }));

it("puts an order in the cart one time for a double click", async () => {
  const again = useAgain();
  await Promise.all([again("Y-10482"), again("Y-10482")]);
  expect([act.mock.calls.length, push.mock.calls]).toEqual([1, [["/cart"]]]);
  await again("Y-10482");
  expect(act).toHaveBeenCalledTimes(2);
});
