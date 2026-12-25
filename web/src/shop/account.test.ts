import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import type { Shop } from "../engine/types";
import { checkManager, keepOrder, myOrders, ownerOf, signIn, signOut, signUp } from "./account";
import { account, accounts, readPrefs } from "./prefs";
import { shop } from "./store";

// The engine reads the orders. Here it finds one that a guest placed.
vi.mock("./store", async (original) => ({ ...(await original<typeof import("./store")>()), engine: async () => hold("Y-9") }));

const PASSWORD = "true size 24";
/** The browser holds these orders, the newest first. */
const hold = (...numbers: string[]) => { shop.value = { orders: numbers.map((number) => ({ number })) } as Shop; };
const seen = () => myOrders.value.map((o) => o.number);

beforeAll(readPrefs);
beforeEach(() => {
  accounts.value = [];
  account.value = null;
  hold();
});

it("signs a new account in at once, and again later in any spelling of the name", async () => {
  expect(await signUp(" Sam ", PASSWORD)).toBeNull();
  expect(account.value).toBe("Sam");
  signOut();
  expect(account.value).toBeNull();
  expect(await signIn("sam", PASSWORD)).toBeNull();
  expect(account.value).toBe("Sam");
});

it("says what is wrong with a new account, and makes none", async () => {
  expect(await signUp(" ", "short")).toEqual({ name: "Enter a user name.", password: "Use 8 characters or more." });
  await signUp("Sam", PASSWORD);
  signOut();
  expect(await signUp("SAM", PASSWORD)).toEqual({ name: "This browser already has an account with this name. Sign in, or choose another name." });
  expect([accounts.value.length, account.value]).toEqual([1, null]);
});

it("says what is wrong with a sign-in, and lets nobody in", async () => {
  await signUp("Sam", PASSWORD);
  signOut();
  expect(await signIn("", "")).toEqual({ name: "Enter your user name.", password: "Enter your password." });
  expect(await signIn("Kim", PASSWORD)).toEqual({ name: "This browser has no account with this name." });
  expect(await signIn("Sam", "true size 25")).toEqual({ password: "This is not the password of this account." });
  expect(account.value).toBeNull();
});

it("never keeps the password, and two accounts with the same one look different", async () => {
  await signUp("Sam", PASSWORD);
  await signUp("Kim", PASSWORD);
  await nextTick();
  expect(localStorage.getItem("yardstick:accounts")).toContain("Kim");
  expect(JSON.stringify({ ...localStorage })).not.toContain(PASSWORD);
  expect(accounts.value[0]!.key).not.toBe(accounts.value[1]!.key);
});

it("shows each account its own orders, and a guest the orders of nobody", async () => {
  hold("Y-1");
  await signUp("Sam", PASSWORD);
  expect(seen(), "a new account takes over what the guest ordered").toEqual(["Y-1"]);
  hold("Y-2", "Y-1");
  keepOrder("Y-2");
  expect(seen()).toEqual(["Y-2", "Y-1"]);

  signOut();
  expect(seen()).toEqual([]);
  hold("Y-3", "Y-2", "Y-1");
  keepOrder("Y-3");
  expect(seen()).toEqual(["Y-3"]);

  await signUp("Kim", PASSWORD);
  expect(seen()).toEqual(["Y-3"]);
  expect(["Y-1", "Y-3", "Y-10470"].map(ownerOf)).toEqual(["Sam", "Kim", undefined]);
  signOut();
  await signIn("Sam", PASSWORD);
  expect(seen()).toEqual(["Y-2", "Y-1"]);
});

it("waits for the orders of the guest when the shop is not read yet", async () => {
  shop.value = null;
  await signUp("Sam", PASSWORD);
  expect(seen()).toEqual(["Y-9"]);
});

it("knows the demo sign-in of the store manager, and no other", () => {
  expect(checkManager("Admin ", "password123")).toBeNull();
  expect(checkManager("Sam", PASSWORD)).toEqual({ name: "The user name of this demo is admin.", password: "The password of this demo is password123." });
  expect(checkManager("admin", PASSWORD)).toEqual({ password: "The password of this demo is password123." });
});
