<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { engine } from "../engine/client";
import type { AlsoBought } from "../engine/protocol";
import { setTitle } from "../router";
import { record } from "../xray/xray";
import AlsoBoughtList from "../shop/AlsoBoughtList.vue";
import BookCover from "../shop/BookCover.vue";
import QtyStepper from "../shop/QtyStepper.vue";
import RecentStrip from "../shop/RecentStrip.vue";
import { formatPrice, useCatalog } from "../shop/catalog";
import { alsoBoughtTitle, booksOf, neighbourhoodDiagram } from "../shop/recs";
import { dispatch, error } from "../shop/session";

const route = useRoute();
const { books, load } = useCatalog();

type Phase = "loading" | "ready" | "failed";
const phase = ref<Phase>(books.value ? "ready" : "loading");
const failure = ref("");
const qty = ref(1);

const book = computed(() => books.value?.find((b) => b.id === route.params.id) ?? null);
watchEffect(() => setTitle(phase.value !== "ready" ? "Book" : book.value ? book.value.title : "Book not found"));

async function start() {
  phase.value = "loading";
  try {
    await load();
    phase.value = "ready";
  } catch (err) {
    failure.value = err instanceof Error ? err.message : String(err);
    phase.value = "failed";
  }
}
onMounted(start);

const alsoPhase = ref<Phase>("loading");
const alsoError = ref("");
const also = shallowRef<AlsoBought | null>(null);
let latest = 0; // a reply for a book the reader has left is dropped

async function loadAlso(index: number, mine = ++latest) {
  alsoPhase.value = "loading";
  try {
    const { value, ms } = await engine().call("alsoBought", index);
    if (mine !== latest) return;
    also.value = value;
    alsoPhase.value = "ready";
    const all = books.value;
    if (all) {
      record({
        title: alsoBoughtTitle(all[index]?.title ?? `book ${index}`),
        trace: value.trace,
        ms,
        naiveSteps: value.naive_steps,
        naiveLabel: "pairs",
        diagram: neighbourhoodDiagram(value, all),
      });
    }
  } catch (err) {
    if (mine !== latest) return;
    alsoError.value = err instanceof Error ? err.message : String(err);
    alsoPhase.value = "failed";
  }
}

const alsoItems = computed(() => {
  const r = also.value;
  const all = books.value;
  if (!r || !all) return [];
  return booksOf(r.items, all).map((b) => ({ book: b, count: r.items.find((i) => i.book === b.index)?.count ?? 0 }));
});

// Opening a book (or moving to another one) counts as a view. The also-bought
// lookup waits for the view, so its picture is the last one in the X-ray.
watch(
  () => (phase.value === "ready" ? book.value?.index : undefined),
  async (index) => {
    qty.value = 1;
    if (index === undefined) return;
    const mine = ++latest;
    also.value = null;
    alsoPhase.value = "loading";
    await dispatch({ type: "viewed", v: 1, book: index });
    if (mine === latest) await loadAlso(index, mine);
  },
  { immediate: true },
);

const added = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
async function addToCart() {
  if (!book.value) return;
  if (await dispatch({ type: "cart_add", v: 1, book: book.value.index, qty: qty.value })) {
    added.value = true;
    clearTimeout(timer);
    timer = setTimeout(() => (added.value = false), 1600);
  }
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <section class="page" aria-live="off">
    <RouterLink to="/" class="back">Back to the shelf</RouterLink>

    <div v-if="phase === 'loading'" class="loading" aria-busy="true">Loading the book…</div>

    <div v-else-if="phase === 'failed'" class="notice failed" role="alert">
      <p>The engine did not answer: {{ failure }}</p>
      <button type="button" class="btn" @click="start">Try again</button>
    </div>

    <div v-else-if="!book" class="notice" data-testid="book-not-found">
      <h1>We do not have that book</h1>
      <p>No book on the shelf has the address “{{ route.params.id }}”.</p>
      <RouterLink to="/" class="btn">Back to the shelf</RouterLink>
    </div>

    <template v-else>
      <article class="book" :aria-labelledby="'t-' + book.index">
        <div class="cover"><BookCover :book="book" size="l" aria-hidden="true" /></div>
        <div class="info">
          <h1 :id="'t-' + book.index">{{ book.title }}</h1>
          <p class="by">{{ book.author }}<template v-if="book.translator">, translated by {{ book.translator }}</template></p>
          <p class="blurb">{{ book.blurb }}</p>
          <dl class="facts">
            <div><dt>Culture</dt><dd>{{ book.culture }}</dd></div>
            <div><dt>Kind</dt><dd>{{ book.kind }}</dd></div>
            <div><dt>Era</dt><dd>{{ book.era }}</dd></div>
            <div><dt>Edition</dt><dd class="num">{{ book.edition_year }}</dd></div>
            <div><dt>Format</dt><dd>{{ book.format }}</dd></div>
            <div><dt>Pages</dt><dd class="num">{{ book.pages }}</dd></div>
          </dl>
          <p class="price"><span class="num">{{ formatPrice(book.price_cents) }}</span> <small>demo price, nothing is charged</small></p>
          <form class="buy" @submit.prevent="addToCart">
            <QtyStepper id="qty" v-model="qty" label="Quantity" />
            <button type="submit" class="btn primary" :class="{ done: added }">{{ added ? "Added" : "Add to cart" }}</button>
          </form>
          <p class="status" role="status">
            <template v-if="added">Added to your cart. <RouterLink to="/cart">Go to the cart</RouterLink></template>
            <template v-else-if="error">{{ error }}</template>
          </p>
        </div>
      </article>
      <AlsoBoughtList :phase="alsoPhase" :items="alsoItems" :error="alsoError" @retry="loadAlso(book.index)" />
      <RecentStrip :exclude="book.index" />
    </template>
  </section>
</template>

<style scoped>
.page { display: grid; gap: 28px; }
.back { justify-self: start; color: var(--ink-2); }
.book { display: grid; grid-template-columns: minmax(180px, 300px) minmax(0, 1fr); gap: clamp(20px, 4vw, 48px); align-items: start; }
.cover { position: sticky; top: 16px; }
.info { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; justify-items: start; }
h1 { font-family: var(--serif); font-size: clamp(30px, 4.4vw, 44px); font-weight: 600; letter-spacing: -0.015em; }
.by { margin: 0; font-size: 18px; color: var(--ink-2); }
.blurb { margin: 0; max-width: 60ch; font-family: var(--serif); font-size: 18px; }
.facts { margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 10px 20px; width: 100%; max-width: 520px; padding: 12px 0; border-block: 1px solid var(--rule); }
dt { font-size: 12px; color: var(--ink-3); }
dd { margin: 0; overflow-wrap: anywhere; }
dd::first-letter { text-transform: uppercase; }
.price { margin: 0; font-size: 26px; font-weight: 600; }
.price small { font-size: 13px; font-weight: 400; color: var(--ink-2); }
.buy { display: flex; align-items: start; gap: 20px; flex-wrap: wrap; }
.status { margin: 0; min-height: 1.5em; font-size: 14px; color: var(--ink-2); }
.btn { display: inline-block; text-decoration: none; border: 1.5px solid var(--ink); background: var(--card); color: var(--ink); padding: 9px 16px; border-radius: var(--r-2); cursor: pointer; }
.btn.primary { margin-top: 26px; background: var(--ink); color: var(--paper); min-width: 8.5em; transition: transform 120ms; }
.btn:active { transform: scale(0.97); }
.btn.done { background: var(--ok); border-color: var(--ok); }
.notice { padding: 24px; border: 1px dashed var(--ink-3); border-radius: var(--r-2); display: grid; gap: 12px; justify-items: start; }
.notice h1 { font-size: 28px; }
.notice p { margin: 0; overflow-wrap: anywhere; }
.failed { color: var(--danger); }
.loading { color: var(--ink-2); min-height: 40dvh; }

@media (max-width: 640px) {
  .book { grid-template-columns: minmax(0, 1fr); }
  .cover { position: static; max-width: 220px; }
  .btn { min-height: 44px; }
}
</style>
