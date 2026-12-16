<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import BookCover from "../shop/BookCover.vue";
import QtyStepper from "../shop/QtyStepper.vue";
import { formatPrice, useCatalog } from "../shop/catalog";
import RefusalNote from "../shop/RefusalNote.vue";
import { dispatch, error, startError, startSession, view } from "../shop/session";

const { books, load } = useCatalog();

type Phase = "loading" | "ready" | "failed";
const phase = ref<Phase>("loading");
const failure = ref("");

async function start() {
  phase.value = "loading";
  try {
    await Promise.all([load(), startSession()]);
    phase.value = "ready";
  } catch (err) {
    failure.value = err instanceof Error ? err.message : String(err);
    phase.value = "failed";
  }
}

const lines = computed(() => {
  const all = books.value;
  if (!all) return [];
  return view.value.cart.flatMap((l) => {
    const book = all[l.book];
    return book ? [{ ...l, book }] : [];
  });
});

const express = ref(false);
/**
 * Checkout: idle --submit--> placing --accepted--> placed (shows the order number)
 *                            placing --refused--> idle (the error shows).
 * While placing, more submits are ignored, so a double click places one order.
 */
type Checkout = { state: "idle" } | { state: "placing" } | { state: "placed"; order: number };
const checkout = ref<Checkout>({ state: "idle" });
async function placeOrder() {
  if (checkout.value.state === "placing") return;
  checkout.value = { state: "placing" };
  if (await dispatch({ type: "checkout", v: 1, express: express.value })) {
    checkout.value = { state: "placed", order: view.value.next_order - 1 };
    express.value = false;
  } else {
    checkout.value = { state: "idle" };
  }
}

const undo = () => dispatch({ type: "undo", v: 1 });
const redo = () => dispatch({ type: "redo", v: 1 });
const setQty = (book: number, qty: number) => dispatch({ type: "cart_set_qty", v: 1, book, qty });

// After Remove, focus goes to the next line's Remove, or to the heading when
// no line follows, so it never falls back to the page body.
const heading = ref<HTMLElement | null>(null);
const list = ref<HTMLElement | null>(null);
async function remove(book: number) {
  const at = lines.value.findIndex((l) => l.book.index === book);
  if (!(await dispatch({ type: "cart_remove", v: 1, book }))) return;
  await nextTick();
  const next = list.value?.querySelectorAll<HTMLButtonElement>("button.remove")[at];
  (next ?? heading.value)?.focus();
}

// The shortcut hint names the keys of this platform; both keys work everywhere.
const apple = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
const undoKeys = apple ? "⌘Z" : "Ctrl+Z";
const redoKeys = apple ? "Shift+⌘Z" : "Ctrl+Shift+Z";

// Cmd/Ctrl+Z undoes, Shift+Cmd/Ctrl+Z redoes. A text field keeps its own undo.
function onKey(e: KeyboardEvent) {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== "z") return;
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
  e.preventDefault();
  void (e.shiftKey ? redo() : undo());
}
onMounted(() => {
  window.addEventListener("keydown", onKey);
  void start();
});
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <section class="cart" aria-labelledby="cart-title">
    <h1 id="cart-title" ref="heading" tabindex="-1">Your cart</h1>

    <div v-if="phase === 'loading'" class="loading" aria-busy="true">Loading your cart…</div>

    <!-- A failed session start is shown once, by the header banner with its reset. -->
    <template v-else-if="phase === 'failed'">
      <div v-if="!startError" class="notice failed" role="alert">
        <p>The engine did not answer: {{ failure }}</p>
        <button type="button" class="btn" @click="start">Try again</button>
      </div>
    </template>

    <template v-else>
      <div class="history" role="group" aria-label="Undo and redo">
        <button type="button" class="btn" :disabled="!view.can_undo" :aria-label="view.undo_label ? `Undo ${view.undo_label}` : 'Undo'" :title="view.undo_label ? `Undo: ${view.undo_label}` : 'Nothing to undo'" aria-keyshortcuts="Meta+Z Control+Z" @click="undo">Undo</button>
        <button type="button" class="btn" :disabled="!view.can_redo" :aria-label="view.redo_label ? `Redo ${view.redo_label}` : 'Redo'" :title="view.redo_label ? `Redo: ${view.redo_label}` : 'Nothing to redo'" aria-keyshortcuts="Meta+Shift+Z Control+Shift+Z" @click="redo">Redo</button>
        <span class="hint mono" aria-hidden="true" data-testid="undo-keys">{{ undoKeys }} undoes, {{ redoKeys }} redoes</span>
      </div>
      <RefusalNote v-if="error" :message="error" />

      <p v-if="checkout.state === 'placed'" class="notice placed" role="status" data-testid="order-placed">
        Demo order <strong class="num">#{{ checkout.order }}</strong> placed. Nothing was charged.
        <RouterLink to="/desk">See it on the desk</RouterLink>
      </p>

      <div v-if="!lines.length" class="notice empty">
        <p>Your cart is empty.</p>
        <RouterLink to="/" class="btn primary">Browse the shelf</RouterLink>
      </div>

      <template v-else>
        <ul ref="list" class="lines" data-testid="cart-lines">
          <li v-for="l in lines" :key="l.book.index" class="line">
            <RouterLink :to="`/book/${l.book.id}`" class="thumb" tabindex="-1" aria-hidden="true"><BookCover :book="l.book" size="s" aria-hidden="true" /></RouterLink>
            <div class="what">
              <RouterLink :to="`/book/${l.book.id}`" class="name">{{ l.book.title }}</RouterLink>
              <p class="by">{{ l.book.author }} · <span class="num">{{ formatPrice(l.unit_cents) }}</span> each</p>
            </div>
            <QtyStepper :id="`qty-${l.book.index}`" :model-value="l.qty" :label="`Quantity of ${l.book.title}`" hide-label @commit="(q) => setQty(l.book.index, q)" />
            <p class="total num"><span class="visually-hidden">Line total </span>{{ formatPrice(l.line_cents) }}</p>
            <button type="button" class="remove" :aria-label="`Remove ${l.book.title}`" @click="remove(l.book.index)">Remove</button>
          </li>
        </ul>
        <p class="subtotal">
          <span>Subtotal, <span class="num">{{ view.item_count }}</span> {{ view.item_count === 1 ? "item" : "items" }}</span>
          <strong class="num" data-testid="subtotal">{{ formatPrice(view.subtotal_cents) }}</strong>
        </p>
        <form class="checkout" aria-labelledby="checkout-title" @submit.prevent="placeOrder">
          <h2 id="checkout-title">Place a demo order</h2>
          <fieldset>
            <legend>Shipping</legend>
            <label><input v-model="express" type="radio" name="shipping" :value="false" /> Standard: served in the order received</label>
            <label><input v-model="express" type="radio" name="shipping" :value="true" /> Express: served before standard orders</label>
          </fieldset>
          <p class="demo">This is a demo shop. Prices are made up and nothing is charged. Placing the order empties your cart and clears its undo history.</p>
          <div><button type="submit" class="btn primary" :disabled="checkout.state === 'placing'">Place demo order</button></div>
        </form>
      </template>
    </template>
  </section>
</template>

<style scoped>
.cart { display: grid; gap: 20px; }
h1 { font-family: var(--serif); font-size: clamp(30px, 4.4vw, 44px); font-weight: 600; }
.history { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.hint { font-size: 12px; color: var(--ink-3); }
.btn { display: inline-block; text-decoration: none; border: 1.5px solid var(--ink); background: var(--card); color: var(--ink); padding: 8px 14px; border-radius: var(--r-2); cursor: pointer; }
.btn:active:not(:disabled) { transform: scale(0.97); }
.btn:disabled { border-color: var(--rule); color: var(--ink-3); cursor: default; }
.btn.primary { background: var(--ink); color: var(--paper); }
.lines { list-style: none; margin: 0; padding: 0; display: grid; }
.line { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto 7ch auto; gap: 8px 20px; align-items: center; padding: 16px 0; border-top: 1px solid var(--rule); }
.line:last-child { border-bottom: 1px solid var(--rule); }
.thumb { display: block; }
.name { font-family: var(--serif); font-weight: 600; font-size: 17px; overflow-wrap: anywhere; }
.by { margin: 2px 0 0; font-size: 13px; color: var(--ink-2); }
.total { margin: 0; text-align: right; font-weight: 600; }
.remove { border: 0; background: none; padding: 6px 4px; color: var(--ink-2); text-decoration: underline; cursor: pointer; justify-self: end; }
.remove:hover { color: var(--danger); }
.remove:active { transform: scale(0.97); }
.subtotal { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; margin: 0; padding-top: 4px; font-size: 18px; }
.subtotal strong { font-size: 26px; }
.checkout { display: grid; gap: 12px; border-top: 1px solid var(--ink); padding-top: 16px; }
.checkout h2 { font-family: var(--serif); font-size: 20px; font-weight: 600; }
fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 6px; }
legend { padding: 0; margin-bottom: 6px; font-size: 13px; color: var(--ink-2); }
fieldset label { display: flex; gap: 8px; align-items: baseline; }
.placed { margin: 0; display: flex; gap: 6px 14px; flex-wrap: wrap; align-items: baseline; }
.demo { margin: 0; font-size: 13px; color: var(--ink-2); }
.notice { padding: 24px; border: 1px dashed var(--ink-3); border-radius: var(--r-2); display: grid; gap: 12px; justify-items: start; }
.notice p { margin: 0; }
.failed { color: var(--danger); margin: 0; }
.loading { color: var(--ink-2); min-height: 30dvh; }

@media (max-width: 640px) {
  .line { grid-template-columns: 48px minmax(0, 1fr) auto; grid-template-areas: "thumb what total" "qty qty remove"; gap: 10px 12px; }
  .thumb { grid-area: thumb; }
  .what { grid-area: what; }
  .total { grid-area: total; }
  .line > :nth-child(3) { grid-area: qty; }
  .remove { grid-area: remove; align-self: center; min-height: 44px; padding: 0 4px; }
  .btn { min-height: 44px; }
}
/* No keyboard on a touch screen, so no shortcut hint. */
@media (hover: none) { .hint { display: none; } }
</style>
