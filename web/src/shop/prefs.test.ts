import { beforeAll, expect, it } from "vitest";
import { nextTick } from "vue";
import { buyer, readPrefs, units } from "./prefs";

/** What this tab hears when another tab changes the storage. */
const heard = (key: string | null, newValue: string | null) => dispatchEvent(new StorageEvent("storage", { key, newValue }));

beforeAll(() => {
  localStorage.setItem("yardstick:units", '"in"');
  readPrefs();
});

it("takes over what the browser kept", () => { expect(units.value).toBe("in"); });
it("takes over what another tab changes, so an old copy never goes back over it", async () => {
  heard("yardstick:buyer", JSON.stringify({ ...buyer.value, name: "Sam Taylor" }));
  buyer.value.city = "Oslo";
  await nextTick();
  expect(JSON.parse(localStorage.getItem("yardstick:buyer")!)).toMatchObject({ name: "Sam Taylor", city: "Oslo" });
});
it("forgets everything when another tab deletes it", async () => {
  buyer.value.name = "Sam Taylor";
  await nextTick();
  heard(null, null);
  expect([units.value, buyer.value.name, buyer.value.city]).toEqual(["cm", "", ""]);
});
