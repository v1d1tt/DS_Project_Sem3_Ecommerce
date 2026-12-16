<script setup lang="ts">
// The top books by copies sold. Shows nothing until at least one order exists.
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { engine } from "../engine/client";
import type { Counted } from "../engine/protocol";
import { record } from "../xray/xray";
import BookCover from "./BookCover.vue";
import { useCatalog } from "./catalog";
import { BESTSELLER_COUNT, bestsellersTitle, booksOf, soldText } from "./recs";
import { startSession } from "./session";

// True when the shelf is showing no search or filter, so this run may take the X-ray.
const props = defineProps<{ record: boolean }>();
const { books, load } = useCatalog();

type Phase = "loading" | "ready" | "failed";
const phase = ref<Phase>("loading");
const failure = ref("");
const items = ref<Counted[]>([]);

async function start() {
  phase.value = "loading";
  try {
    await Promise.all([load(), startSession()]);
    const { value, ms } = await engine().call("bestsellers", BESTSELLER_COUNT);
    items.value = value.items;
    phase.value = "ready";
    // A search the reader just ran keeps the X-ray.
    if (value.items.length && props.record) {
      record({ title: bestsellersTitle(value), trace: value.trace, ms, naiveSteps: value.naive_steps, naiveLabel: "sort", diagram: { kind: "none" } });
    }
  } catch (err) {
    failure.value = err instanceof Error ? err.message : String(err);
    phase.value = "failed";
  }
}
onMounted(start);

const shown = computed(() => {
  const all = books.value ?? [];
  const known = booksOf(items.value, all);
  return known.map((book) => ({ book, count: items.value.find((i) => i.book === book.index)?.count ?? 0 }));
});
</script>

<template>
  <section v-if="phase === 'failed'" class="best failed" role="alert">
    <p>The bestsellers did not load: {{ failure }}</p>
    <button type="button" class="btn primary" @click="start">Try again</button>
  </section>
  <section v-else-if="phase === 'ready' && shown.length" class="best" aria-labelledby="best-title" data-testid="bestsellers">
    <h2 id="best-title">Bestsellers</h2>
    <ol>
      <li v-for="(s, i) in shown" :key="s.book.index">
        <RouterLink :to="`/book/${s.book.id}`" class="item">
          <span class="rank num" aria-hidden="true">{{ i + 1 }}</span>
          <span class="thumb"><BookCover :book="s.book" size="s" aria-hidden="true" /></span>
          <span class="text">
            <span class="title">{{ s.book.title }}</span>
            <span class="sold">{{ soldText(s.count) }}</span>
          </span>
        </RouterLink>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.best { display: grid; gap: 10px; }
h2 { font-size: 14px; font-weight: 600; font-family: var(--ui); }
ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); gap: 12px 20px; }
.item { display: flex; gap: 10px; align-items: center; text-decoration: none; color: inherit; }
.thumb { flex: none; width: 48px; }
.item :deep(.cover) { transition: transform 180ms cubic-bezier(0.2, 0.7, 0.2, 1); }
.item:hover :deep(.cover) { transform: translateY(-2px); }
.rank { width: 1.5ch; color: var(--ink-3); text-align: right; }
.text { display: grid; gap: 2px; min-width: 0; }
.title { font-family: var(--serif); font-weight: 600; font-size: 15px; overflow-wrap: anywhere; }
.sold { font-size: 12px; color: var(--ink-2); }
.failed { padding: 16px; border: 1px dashed var(--ink-3); border-radius: var(--r-2); justify-items: start; color: var(--danger); }
.failed p { margin: 0; }
.btn { border: 1.5px solid var(--ink); background: var(--ink); color: var(--paper); padding: 8px 14px; border-radius: var(--r-2); cursor: pointer; }
.btn:active { transform: scale(0.97); }
</style>
