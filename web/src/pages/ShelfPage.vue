<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { engine } from "../engine/client";
import type { BrowseResult, Sort } from "../engine/protocol";
import BestsellersStrip from "../shop/BestsellersStrip.vue";
import BookCard from "../shop/BookCard.vue";
import RecentStrip from "../shop/RecentStrip.vue";
import BrowseBar from "../shop/BrowseBar.vue";
import SearchBox from "../shop/SearchBox.vue";
import { buildQuery, dollarsToCents, normalizeRange, rangeLabel, rankText, readDollars, readSort, runTitle } from "../shop/browse";
import { useCatalog } from "../shop/catalog";
import { record } from "../xray/xray";

const route = useRoute();
const router = useRouter();
const { books, load } = useCatalog();

/**
 * The shelf: loading until the first browse answers, then ready with that answer.
 * Any browse can fail (failed, with "Try again"); any later browse that answers
 * brings the shelf back to ready. The result lives inside "ready", so the page
 * cannot be "ready" without one.
 */
type Shelf = { state: "loading" } | { state: "ready"; result: BrowseResult } | { state: "failed"; error: string };
const shelf = shallowRef<Shelf>({ state: "loading" });
const result = computed(() => (shelf.value.state === "ready" ? shelf.value.result : null));
const query = ref(typeof route.query.q === "string" ? route.query.q : "");
// Sort and range come from the URL but are checked: unknown values fall back to the defaults.
const sort = ref<Sort>(readSort(route.query.sort));
const min = ref<number | null>(readDollars(route.query.min));
const max = ref<number | null>(readDollars(route.query.max));

/** The shop's price bounds in whole dollars, known once the catalog is loaded. */
const bounds = computed(() => {
  const all = books.value;
  if (!all?.length) return null;
  const cents = all.map((b) => b.price_cents);
  return { lo: Math.floor(Math.min(...cents) / 100), hi: Math.floor(Math.max(...cents) / 100) };
});
const active = computed(() => sort.value !== "relevance" || min.value !== null || max.value !== null);

let latest = 0; // replies to older requests are dropped
async function run() {
  const b = bounds.value;
  if (!b) return;
  const mine = ++latest;
  const minD = min.value ?? b.lo;
  const maxD = max.value ?? b.hi;
  const [minC, maxC] = dollarsToCents(minD, maxD);
  try {
    const { value, ms } = await engine().call("browse", query.value, minC, maxC, sort.value);
    if (mine !== latest) return;
    shelf.value = { state: "ready", result: value };
    const trie = { label: "trie", trace: value.trie_trace };
    if (value.price_active) {
      const range = rangeLabel(minD, maxD);
      const byPrice = value.sort === "price_asc" || value.sort === "price_desc";
      record({
        title: runTitle(value.sort, value.books.length, range, min.value !== null || max.value !== null),
        trace: value.tree_trace,
        ms,
        naiveSteps: value.naive_steps,
        naiveLabel: byPrice ? "sort" : "filter",
        diagram: { kind: "tree", tree: value.tree, inRange: value.in_range, range },
        also: value.terms.length ? trie : undefined,
      });
    } else if (value.terms.length) {
      record({
        title: `Searched for “${value.terms.join(" ")}”`,
        trace: value.trie_trace,
        ms,
        naiveSteps: value.trie_naive_steps,
        naiveLabel: "scan",
        diagram: { kind: "trie", path: value.path, terms: value.terms, completion: value.completion, nodes: value.trie_nodes, words: value.trie_words },
      });
    }
  } catch (err) {
    if (mine === latest) shelf.value = { state: "failed", error: err instanceof Error ? err.message : String(err) };
  }
}

function syncUrl() {
  void router.replace({ query: buildQuery(query.value, sort.value, min.value, max.value) });
}

watch([query, sort, min, max], () => {
  void run();
  syncUrl();
});

function reset() {
  sort.value = "relevance";
  min.value = null;
  max.value = null;
}

async function start() {
  shelf.value = { state: "loading" };
  try {
    await load();
  } catch (err) {
    shelf.value = { state: "failed", error: err instanceof Error ? err.message : String(err) };
    return;
  }
  const b = bounds.value;
  if (b) {
    // Fit what the URL said to this shop (swap, clamp), then show the clean URL.
    const fit = normalizeRange(min.value, max.value, b.lo, b.hi);
    min.value = fit.min;
    max.value = fit.max;
  }
  await run(); // moves the shelf to ready or failed
  syncUrl();
}
onMounted(start);

const shown = computed(() => {
  const all = books.value;
  const r = result.value;
  if (!all || !r) return [];
  return r.books.map((i) => all[i]!).filter(Boolean);
});

const summary = computed(() => {
  const r = result.value;
  const b = bounds.value;
  if (!r || !b) return "";
  return `${rangeLabel(min.value ?? b.lo, max.value ?? b.hi)} · ${rankText(r, books.value?.length ?? 0)}`;
});
</script>

<template>
  <section class="shelf" aria-labelledby="shelf-title">
    <div class="intro">
      <h1 id="shelf-title">Two hundred old stories, indexed by hand</h1>
      <p>
        Epics, sagas and histories in public-domain English editions. Every search
        below walks a trie written in Rust and running in your browser; the X-ray
        shows the walk. Sorting by price and the price range run on an AVL tree, also
        written in Rust.
      </p>
    </div>

    <RecentStrip />

    <SearchBox v-model="query" :completion="result?.completion ?? null" :count="result ? result.books.length : null" :total="books?.length ?? 0" />
    <BrowseBar v-if="bounds" v-model:sort="sort" v-model:min="min" v-model:max="max" :lo="bounds.lo" :hi="bounds.hi" :summary="summary" :active="active" @reset="reset" />

    <BestsellersStrip :record="!query.trim() && !active" />

    <div v-if="shelf.state === 'loading'" class="grid" aria-busy="true">
      <span class="visually-hidden">Loading books…</span>
      <div v-for="i in 12" :key="i" class="skeleton" aria-hidden="true" />
    </div>

    <div v-else-if="shelf.state === 'failed'" class="failed" role="alert">
      <p>The engine did not answer: {{ shelf.error }}</p>
      <button type="button" class="btn primary" @click="start">Try again</button>
    </div>

    <template v-else>
      <ul v-if="shown.length" class="grid" data-testid="shelf-grid">
        <li v-for="b in shown" :key="b.index"><BookCard :book="b" /></li>
      </ul>
      <div v-else-if="min !== null || max !== null" class="none">
        <p>No book{{ query.trim() ? ` matches “${query.trim()}”` : "" }} in this price range.</p>
        <button type="button" class="btn primary" @click="reset">Reset sort and prices</button>
      </div>
      <div v-else class="none">
        <p>No book matches every word of “{{ query.trim() }}”.</p>
        <button type="button" class="btn primary" @click="query = ''">Clear the search</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.shelf { display: grid; gap: 24px; }
.intro h1 { font-family: var(--serif); font-size: clamp(30px, 4.4vw, 46px); font-weight: 600; max-width: 18ch; letter-spacing: -0.015em; }
.intro p { color: var(--ink-2); max-width: 62ch; margin: 10px 0 0; font-size: 17px; }
.grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 32px 22px; }
.grid li { animation: rise 260ms both; }
.skeleton { aspect-ratio: 2 / 3.6; border-radius: var(--r-1); background: linear-gradient(90deg, var(--paper-2), var(--card), var(--paper-2)); background-size: 300% 100%; animation: shimmer 1.2s infinite linear; }
.failed, .none { padding: 24px; border: 1px dashed var(--ink-3); border-radius: var(--r-2); display: grid; gap: 12px; justify-items: start; }
.failed { color: var(--danger); }
.btn { border: 1.5px solid var(--ink); background: var(--ink); color: var(--paper); padding: 8px 14px; border-radius: var(--r-2); cursor: pointer; }
.btn:active { transform: scale(0.97); }
@keyframes rise { from { opacity: 0; transform: translateY(6px); } }
@keyframes shimmer { to { background-position: -300% 0; } }
</style>
