<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { engine } from "../engine/client";
import type { SearchResult } from "../engine/protocol";
import BookCard from "../shop/BookCard.vue";
import RecentStrip from "../shop/RecentStrip.vue";
import SearchBox from "../shop/SearchBox.vue";
import { useCatalog } from "../shop/catalog";
import { record } from "../xray/xray";

const route = useRoute();
const router = useRouter();
const { books, load } = useCatalog();

type Phase = "loading" | "ready" | "failed";
const phase = ref<Phase>(books.value ? "ready" : "loading");
const error = ref("");
const query = ref(typeof route.query.q === "string" ? route.query.q : "");
const result = shallowRef<SearchResult | null>(null);

let latest = 0; // replies to older keystrokes are dropped
async function run(q: string) {
  const mine = ++latest;
  try {
    const { value, ms } = await engine().call("search", q);
    if (mine !== latest) return;
    result.value = value;
    if (value.terms.length) {
      record({
        title: `Searched for “${value.terms.join(" ")}”`,
        trace: value.trace,
        ms,
        naiveSteps: value.naive_steps,
        naiveLabel: "scan",
        diagram: { kind: "trie", path: value.path, terms: value.terms, completion: value.completion, nodes: value.trie_nodes, words: value.trie_words },
      });
    }
  } catch (err) {
    if (mine === latest) {
      phase.value = "failed";
      error.value = err instanceof Error ? err.message : String(err);
    }
  }
}

watch(query, (q) => {
  void run(q);
  void router.replace({ query: q.trim() ? { q } : {} });
});

async function start() {
  phase.value = "loading";
  try {
    await load();
    await run(query.value);
    phase.value = "ready";
  } catch (err) {
    phase.value = "failed";
    error.value = err instanceof Error ? err.message : String(err);
  }
}
onMounted(start);

const shown = computed(() => {
  const all = books.value;
  const r = result.value;
  if (!all || !r) return [];
  return r.books.map((i) => all[i]!).filter(Boolean);
});
</script>

<template>
  <section class="shelf" aria-labelledby="shelf-title">
    <div class="intro">
      <h1 id="shelf-title">Two hundred old stories, indexed by hand</h1>
      <p>
        Epics, sagas and histories in public-domain English editions. Every search
        below walks a trie written in Rust and running in your browser; the X-ray
        shows the walk.
      </p>
    </div>

    <RecentStrip />

    <SearchBox v-model="query" :completion="result?.completion ?? null" :count="result ? result.books.length : null" :total="books?.length ?? 0" />

    <div v-if="phase === 'loading'" class="grid" aria-busy="true" aria-label="Loading books">
      <div v-for="i in 12" :key="i" class="skeleton" />
    </div>

    <div v-else-if="phase === 'failed'" class="failed" role="alert">
      <p>The engine did not answer: {{ error }}</p>
      <button type="button" class="btn" @click="start">Try again</button>
    </div>

    <template v-else>
      <ul v-if="shown.length" class="grid" data-testid="shelf-grid">
        <li v-for="b in shown" :key="b.index"><BookCard :book="b" /></li>
      </ul>
      <div v-else class="none">
        <p>No book matches every word of “{{ query.trim() }}”.</p>
        <button type="button" class="btn" @click="query = ''">Clear the search</button>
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
