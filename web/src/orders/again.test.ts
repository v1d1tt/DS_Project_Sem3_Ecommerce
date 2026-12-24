import { beforeEach, expect, it, vi } from "vitest";
import { SAMPLE } from "../cart/address";
import { buyer } from "../shop/prefs";
import { useAgain } from "./again";

const push = vi.hoisted(() => vi.fn(async () => undefined));
const act = vi.hoisted(() => vi.fn(async (): Promise<unknown> => ({ cart: { notices: [] } })));
const shop = vi.hoisted(() => ({ value: { cart: { lines: [] as unknown[] } } }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("../shop/say", () => ({ act }));
vi.mock("../shop/store", () => ({ shop }));

beforeEach(() => {
  vi.clearAllMocks();
  shop.value.cart.lines = [];
  buyer.value = { ...SAMPLE };
});

it("puts an order in the cart one time for a double click", async () => {
  const again = useAgain();
  await Promise.all([again("Y-10482"), again("Y-10482")]);
  expect([act.mock.calls.length, push.mock.calls]).toEqual([1, [["/checkout"]]]);
  await again("Y-10482");
  expect(act).toHaveBeenCalledTimes(2);
});
it("goes to the cart when there is something to look at first", async () => {
  const again = useAgain();
  buyer.value = { ...SAMPLE, city: "" };
  await again("Y-10482");
  buyer.value = { ...SAMPLE };
  shop.value.cart.lines = [{}];
  await again("Y-10482");
  shop.value.cart.lines = [];
  act.mockResolvedValueOnce({ cart: { notices: ["Only 1 left of it."] } });
  await again("Y-10482");
  expect(push.mock.calls).toEqual([["/cart"], ["/cart"], ["/cart"]]);
});
it("stays when the change did not work", async () => {
  act.mockResolvedValueOnce(null);
  await useAgain()("Y-10482");
  expect(push).not.toHaveBeenCalled();
});
