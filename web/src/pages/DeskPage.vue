<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { formatPrice, useCatalog } from "../shop/catalog";
import { newSeed, parseCount, SERVED_KEPT } from "../shop/desk";
import RefusalNote from "../shop/RefusalNote.vue";
import { dispatch, error, startError, startSession, view } from "../shop/session";
import type { OrderView } from "../engine/protocol";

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
onMounted(start);

const countText = ref("5");
const countError = ref("");

const serveNext = () => dispatch({ type: "serve", v: 1 });
const putBack = () => dispatch({ type: "unserve", v: 1 });

async function addShoppers() {
  const r = parseCount(countText.value);
  if (!r.ok) {
    countError.value = r.message;
    return;
  }
  countError.value = "";
  await dispatch({ type: "simulate", v: 1, seed: newSeed(), count: r.count });
}

const what = computed(() => {
  const all = books.value;
  return (o: OrderView) =>
    o.lines.map((l) => `${all?.[l.book]?.title ?? `book ${l.book}`}${l.qty > 1 ? ` × ${l.qty}` : ""}`).join(", ");
});
</script>

<template>
  <section class="desk" aria-labelledby="desk-title">
    <h1 id="desk-title">Order desk</h1>
    <p class="lede">Demo orders wait here. Express orders go first, then the oldest. Nothing is shipped or charged.</p>

    <div v-if="phase === 'loading'" class="loading" aria-busy="true">Loading the desk…</div>

    <!-- A failed session start is shown once, by the header banner with its reset. -->
    <template v-else-if="phase === 'failed'">
      <div v-if="!startError" class="notice failed" role="alert">
        <p>The engine did not answer: {{ failure }}</p>
        <button type="button" class="btn" @click="start">Try again</button>
      </div>
    </template>

    <template v-else>
      <div class="controls">
        <button type="button" class="btn primary" :disabled="!view.waiting.length" @click="serveNext">Serve next</button>
        <form class="sim" @submit.prevent="addShoppers">
          <label for="shopper-count">Simulated shoppers, 1 to 20</label>
          <div class="row">
            <input id="shopper-count" v-model="countText" class="num" type="text" inputmode="numeric" autocomplete="off" :aria-invalid="!!countError" aria-describedby="shopper-hint" />
            <button type="submit" class="btn">Add simulated shoppers</button>
          </div>
          <p id="shopper-hint" class="hint" :class="{ bad: countError }" role="status">{{ countError }}</p>
        </form>
      </div>
      <RefusalNote v-if="error" :message="error" />

      <section aria-labelledby="waiting-title">
        <h2 id="waiting-title">Waiting <span class="num count">{{ view.waiting.length }}</span></h2>
        <div v-if="!view.waiting.length" class="notice empty" data-testid="waiting-empty">
          <p>No orders are waiting.</p>
          <div class="actions">
            <RouterLink to="/cart" class="btn">Place one from your cart</RouterLink>
          </div>
        </div>
        <ol v-else class="orders" data-testid="waiting">
          <li v-for="(o, i) in view.waiting" :key="o.seq" class="order" :data-seq="o.seq">
            <span class="pos num"><span class="visually-hidden">Place in the queue: </span>{{ i + 1 }}</span>
            <div class="who">
              <p class="head">
                <strong class="num">#{{ o.seq }}</strong>
                <span class="label">{{ o.label }}</span>
                <span v-if="o.express" class="tag express">Express</span>
                <span v-else class="tag">Standard</span>
              </p>
              <p class="lines">{{ what(o) }}</p>
            </div>
            <p class="total num">{{ formatPrice(o.total_cents) }}</p>
          </li>
        </ol>
      </section>

      <section aria-labelledby="served-title">
        <h2 id="served-title">Served <span class="num count">{{ view.served.length }}</span></h2>
        <div class="put-back">
          <button type="button" class="btn" :disabled="!view.served.length" @click="putBack">Put back last served</button>
        </div>
        <p v-if="view.served.length >= SERVED_KEPT" class="kept">The desk keeps the last {{ SERVED_KEPT }} served orders. Older ones cannot be put back.</p>
        <div v-if="!view.served.length" class="notice empty" data-testid="served-empty">
          <p>Nothing served yet.</p>
          <button v-if="view.waiting.length" type="button" class="btn" @click="serveNext">Serve the first order</button>
        </div>
        <ol v-else class="orders" data-testid="served">
          <li v-for="o in view.served" :key="o.seq" class="order" :data-seq="o.seq">
            <span class="pos num" aria-hidden="true" />
            <div class="who">
              <p class="head">
                <strong class="num">#{{ o.seq }}</strong>
                <span class="label">{{ o.label }}</span>
                <span v-if="o.express" class="tag express">Express</span>
                <span v-else class="tag">Standard</span>
              </p>
              <p class="lines">{{ what(o) }}</p>
            </div>
            <p class="total num">{{ formatPrice(o.total_cents) }}</p>
          </li>
        </ol>
      </section>
    </template>
  </section>
</template>

<style scoped>
.desk { display: grid; gap: 20px; }
h1 { font-family: var(--serif); font-size: clamp(30px, 4.4vw, 44px); font-weight: 600; }
h2 { font-family: var(--serif); font-size: 22px; font-weight: 600; margin-bottom: 10px; }
.count { font-family: var(--mono); font-size: 14px; color: var(--ink-2); margin-left: 6px; }
.lede { margin: 0; color: var(--ink-2); max-width: 60ch; }
.controls { display: flex; flex-wrap: wrap; gap: 20px 32px; align-items: flex-start; }
.sim { display: grid; gap: 6px; }
.sim label { font-size: 13px; color: var(--ink-2); }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
.row input { width: 6ch; padding: 8px; border: 1.5px solid var(--ink-3); border-radius: var(--r-2); background: var(--card); text-align: center; }
.row input[aria-invalid="true"] { border-color: var(--danger); }
.hint { margin: 0; min-height: 1.4em; font-size: 13px; }
.hint.bad, .failed { color: var(--danger); }
.btn { display: inline-block; text-decoration: none; border: 1.5px solid var(--ink); background: var(--card); color: var(--ink); padding: 8px 14px; border-radius: var(--r-2); cursor: pointer; }
.btn:active:not(:disabled) { transform: scale(0.97); }
.btn:disabled { border-color: var(--rule); color: var(--ink-3); cursor: default; }
.btn.primary { background: var(--ink); color: var(--paper); }
.btn.primary:disabled { background: var(--paper-2); color: var(--ink-3); }
.put-back { margin-bottom: 10px; }
.kept { margin: 0 0 10px; font-size: 13px; color: var(--ink-2); }
.orders { list-style: none; margin: 0; padding: 0; display: grid; }
.order { display: grid; grid-template-columns: 3ch minmax(0, 1fr) auto; gap: 4px 14px; align-items: baseline; padding: 12px 0; border-top: 1px solid var(--rule); }
.order:last-child { border-bottom: 1px solid var(--rule); }
.pos { color: var(--ink-3); text-align: right; }
.head { margin: 0; display: flex; gap: 4px 10px; flex-wrap: wrap; align-items: baseline; }
.label { color: var(--ink-2); }
.tag { font-size: 12px; border: 1px solid var(--rule); border-radius: var(--r-1); padding: 0 6px; color: var(--ink-2); }
.tag.express { background: var(--ink); border-color: var(--ink); color: var(--paper); }
.lines { margin: 2px 0 0; font-size: 13px; color: var(--ink-2); overflow-wrap: anywhere; }
.total { margin: 0; font-weight: 600; }
.notice { padding: 20px; border: 1px dashed var(--ink-3); border-radius: var(--r-2); display: grid; gap: 12px; justify-items: start; }
.notice p { margin: 0; }
.loading { color: var(--ink-2); min-height: 30dvh; }
@media (max-width: 640px) {
  .btn, .row input { min-height: 44px; }
}
</style>
