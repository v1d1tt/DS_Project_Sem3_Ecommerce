// The demo sign-in. The accounts live in this browser, so they are for show and protect nothing:
// who can use the browser can also read what it keeps. See docs/adr/0014-demo-sign-in.md.
import { computed } from "vue";
import { account, accounts } from "./prefs";
import { engine, shop } from "./store";

/** The sign-in of the store manager. The page shows it, so it is no secret. */
export const MANAGER = { name: "admin", password: "password123" };

/** One sentence for each field that is not right. */
export interface Problems { name?: string; password?: string }
const problemsIn = (all: Record<keyof Problems, string | false | undefined>): Problems | null => {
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
export const checkManager = (name: string, password: string) => problemsIn({
  name: name.trim().toLowerCase() !== MANAGER.name && `The user name of this demo is ${MANAGER.name}.`,
  password: password !== MANAGER.password && `The password of this demo is ${MANAGER.password}.`,
});

/** The name of the account that placed this order. Undefined when a guest did. */
export const ownerOf = (number: string) => accounts.value.find((a) => a.orders.includes(number))?.name;
/** The orders of the account that is signed in. A guest sees the orders of nobody. */
export const myOrders = computed(() => (shop.value?.orders ?? []).filter((o) => (ownerOf(o.number) ?? null) === account.value));
/** Call this with a new order, so that it belongs to who is signed in. */
export function keepOrder(number: string) {
  accounts.value.find((a) => a.name === account.value)?.orders.push(number);
}
