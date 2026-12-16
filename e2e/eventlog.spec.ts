import { expect, expectNoSidewaysScroll, test } from "./fixtures";
import type { Page } from "@playwright/test";

// The saved log lives in idb-keyval's default store. These helpers read and
// write it directly, to stand in for a damaged log or an old deploy.
const KEY = "trie-true:events:v1";
type Saved = { catalog: string; events: unknown[] };

function readSaved(page: Page): Promise<Saved | undefined> {
  return page.evaluate(
    (key) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("keyval-store");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction("keyval", "readonly").objectStore("keyval").get(key);
          req.onsuccess = () => {
            open.result.close();
            resolve(req.result);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    KEY,
  );
}

function writeSaved(page: Page, value: unknown): Promise<void> {
  return page.evaluate(
    ([key, v]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("keyval-store");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("keyval", "readwrite");
          tx.objectStore("keyval").put(v, key as string);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [KEY, value] as const,
  );
}

/** Add the first shelf book to the cart, wait until the log is saved, and return the saved log. */
async function addFirstBook(page: Page): Promise<Saved> {
  await page.goto("/");
  const grid = page.getByTestId("shelf-grid");
  await grid.getByRole("article").first().waitFor();
  await grid.getByRole("article").first().getByRole("heading").click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("link", { name: /Cart, 1 item/ })).toBeVisible();
  const hasAdd = (saved: Saved | undefined) => !!saved?.events.some((e) => (e as { type: string }).type === "cart_add");
  await expect.poll(async () => hasAdd(await readSaved(page))).toBe(true);
  return (await readSaved(page))!;
}

const xray = (page: Page) => page.locator("section[aria-labelledby=xray-title]");

test.describe("the saved event log", () => {
  test("a damaged log still replays: bad entries are skipped and counted", async ({ page }) => {
    const saved = await addFirstBook(page);
    const add = saved.events.find((e) => (e as { type: string }).type === "cart_add") as { book: number };
    const valid = saved.events.length + 1;
    const damaged = [
      ...saved.events,
      { type: "cart_add", v: 1, book: -1, qty: 1 },
      { type: "foo", v: 1 },
      { type: "cart_add", v: 1, book: add.book, qty: 1.5 },
      null,
      "not an event",
      { type: "cart_add", v: 1, book: add.book, qty: 2 },
    ];
    await writeSaved(page, { ...saved, events: damaged });
    await page.goto("/cart");
    await expect(page.getByRole("link", { name: /Cart, 3 items/ })).toBeVisible();
    await expect(xray(page).getByText(`Replayed ${valid} events from this browser's log (5 skipped)`)).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);

    // The next change is saved after the damaged entries, and a second reload agrees.
    await page.getByRole("button", { name: /^One more, quantity of/ }).click();
    await expect(page.getByRole("link", { name: /Cart, 4 items/ })).toBeVisible();
    await expect.poll(async () => (await readSaved(page))?.events.length).toBe(damaged.length + 1);
    await page.reload();
    await expect(page.getByRole("link", { name: /Cart, 4 items/ })).toBeVisible();
  });

  test("a log the engine refuses offers Reset saved session, which starts fresh", async ({ page }) => {
    const saved = await addFirstBook(page);
    // Longer than the engine's cap of 5,000 entries: the page never writes this.
    const tooLong = Array.from({ length: 5001 }, () => saved.events[0]);
    await writeSaved(page, { ...saved, events: tooLong });
    await page.goto("/cart");
    const banner = page.getByRole("alert").filter({ hasText: "Your saved cart and orders could not be loaded" });
    await expect(banner).toContainText("the saved log has 5001 events; the most is 5000");
    // One notice only: the cart page does not repeat the failure under the banner.
    await expect(page.getByRole("alert")).toHaveCount(1);
    await expect(page.getByText("The engine did not answer")).toHaveCount(0);
    await page.setViewportSize({ width: 375, height: 800 });
    await expectNoSidewaysScroll(page);

    await banner.getByRole("button", { name: "Reset saved session" }).click();
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await expect(banner).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Cart", exact: true })).toBeVisible();
    expect(await readSaved(page)).toBeUndefined();
  });

  test("a log saved for another catalog is dropped, and the visitor is told once", async ({ page }) => {
    const saved = await addFirstBook(page);
    expect(saved.catalog).toMatch(/^[0-9a-f]{16}$/);
    await writeSaved(page, { ...saved, catalog: "0000000000000000" });
    await page.goto("/cart");
    const note = page.getByRole("status").filter({ hasText: "This shop was updated since your last visit, so your saved cart and orders were cleared." });
    await expect(note).toBeVisible();
    await expect(page.getByRole("link", { name: "Cart", exact: true })).toBeVisible();
    await expect.poll(async () => await readSaved(page)).toEqual({ catalog: saved.catalog, events: [] });

    await page.reload();
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await expect(note).toHaveCount(0);
  });

  test("a log from before logs named their catalog is dropped the same way", async ({ page }) => {
    const saved = await addFirstBook(page);
    await writeSaved(page, saved.events);
    await page.goto("/cart");
    await expect(page.getByText("This shop was updated since your last visit")).toBeVisible();
    await expect(page.getByRole("link", { name: "Cart", exact: true })).toBeVisible();
  });
});
