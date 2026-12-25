// The demo sign-in. The accounts live in this browser, so they are for show and protect nothing:
// who can use the browser can also read what it keeps. See docs/adr/0014-demo-sign-in.md.
import { computed } from "vue";
import { account, accounts } from "./prefs";
import { engine, shop } from "./store";

/** What `keyOf` makes of the user name and the password of the store manager. The two words are in no file. */
const MANAGER = { salt: "c9e61846-df9f-4358-b205-f144b2150a03", key: "4F5DZrZ4PykTqfGqlJnxuZaI232E4/eIQ5iRaNxVTO4=" };

/** One sentence for each field that is not right, or one for both when the page does not say which it is. */
export interface Problems { name?: string; password?: string; both?: string }
const problemsIn = (all: Record<"name" | "password", string | false | undefined>): Problems | null => {
  const found = Object.entries(all).filter(([, text]) => text);
  return found.length ? Object.fromEntries(found) : null;
};

const find = (name: string) => accounts.value.find((a) => a.name.toLowerCase() === name.trim().toLowerCase());

/** What a password gives together with the salt. The password can't be read from it, only guessed. */
async function keyOf(password: string, salt: string) {
  const bytes = (text: string) => new TextEncoder().encode(text);
  const from = await crypto.subtle.importKey("raw", bytes(password), "PBKDF2", false, ["deriveBits"]);
  // OWASP asks for 600,000 rounds with SHA-256.
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes(salt), iterations: 600_000 }, from, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

/** Makes an account and signs it in. It takes over what the guest ordered. */
export async function signUp(name: string, password: string): Promise<Problems | null> {
  const problems = problemsIn({
    name: !name.trim() ? "Enter a user name." : find(name) && "This browser already has an account with this name. Sign in, or choose another name.",
    password: password.length < 8 && "Use 8 characters or more.",
  });
  if (problems) return problems;
  const salt = crypto.randomUUID();
  const key = await keyOf(password, salt);
  if (!shop.value) await engine();
  const orders = (shop.value?.orders ?? []).map((o) => o.number).filter((number) => !ownerOf(number));
  accounts.value.push({ name: name.trim(), salt, key, orders });
  account.value = name.trim();
  return null;
}

export async function signIn(name: string, password: string): Promise<Problems | null> {
  const found = find(name);
  const problems = problemsIn({
    name: !name.trim() ? "Enter your user name." : !found && "This browser has no account with this name.",
    password: !password && "Enter your password.",
  });
  if (problems || !found) return problems;
  if ((await keyOf(password, found.salt)) !== found.key) return { password: "This is not the password of this account." };
  account.value = found.name;
  return null;
}

export const signOut = () => { account.value = null; };

/** Only looks at the two words. The manager's page opens itself when they are right. */
export async function checkManager(name: string, password: string): Promise<Problems | null> {
  const problems = problemsIn({ name: !name.trim() && "Enter your user name.", password: !password && "Enter your password." });
  if (problems) return problems;
  const key = await keyOf(`${name.trim().toLowerCase()}\n${password}`, MANAGER.salt);
  return key === MANAGER.key ? null : { both: "Wrong credentials. Check the user name and the password." };
}

/** The name of the account that placed this order. Undefined when a guest did. */
export const ownerOf = (number: string) => accounts.value.find((a) => a.orders.includes(number))?.name;
/** The orders of the account that is signed in. A guest sees the orders of nobody. */
export const myOrders = computed(() => (shop.value?.orders ?? []).filter((o) => (ownerOf(o.number) ?? null) === account.value));
/** Call this with a new order, so that it belongs to who is signed in. */
export function keepOrder(number: string) {
  accounts.value.find((a) => a.name === account.value)?.orders.push(number);
}
