<script setup lang="ts">
// "Readers also bought" on a book page: explicit loading, failed and empty states.
import { RouterLink } from "vue-router";
import type { Book } from "../engine/protocol";
import BookCover from "./BookCover.vue";
import { togetherText } from "./recs";

export interface AlsoItem {
  book: Book;
  count: number;
}

defineProps<{ phase: "loading" | "ready" | "failed"; items: AlsoItem[]; error: string }>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <section class="also" aria-labelledby="also-title" data-testid="also-bought">
    <h2 id="also-title">Readers also bought</h2>
    <p v-if="phase === 'loading'" class="quiet" aria-busy="true">Looking at past orders…</p>
    <div v-else-if="phase === 'failed'" class="failed" role="alert">
      <p>The engine did not answer: {{ error }}</p>
      <button type="button" class="btn" @click="$emit('retry')">Try again</button>
    </div>
    <div v-else-if="!items.length" class="empty" data-testid="also-empty">
      <p>Nobody has bought this with another book yet.</p>
      <RouterLink to="/desk" class="btn">Add simulated shoppers at the desk</RouterLink>
    </div>
    <ul v-else class="list" data-testid="also-list">
      <li v-for="i in items" :key="i.book.index">
        <RouterLink :to="`/book/${i.book.id}`" class="card">
          <span class="thumb"><BookCover :book="i.book" size="s" aria-hidden="true" /></span>
          <span class="text">
            <span class="title">{{ i.book.title }}</span>
            <span class="times">{{ togetherText(i.count) }}</span>
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.also { display: grid; gap: 12px; }
h2 { font-family: var(--serif); font-size: 22px; font-weight: 600; }
.quiet { margin: 0; color: var(--ink-2); }
.list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 12px 20px; }
.card { display: flex; gap: 12px; align-items: center; text-decoration: none; color: inherit; }
.thumb { flex: none; width: 48px; }
.card :deep(.cover) { transition: transform 180ms cubic-bezier(0.2, 0.7, 0.2, 1); }
.card:hover :deep(.cover) { transform: translateY(-2px); }
.text { display: grid; gap: 2px; min-width: 0; }
.title { font-family: var(--serif); font-weight: 600; overflow-wrap: anywhere; }
.times { font-size: 13px; color: var(--ink-2); }
.empty, .failed { padding: 20px; border: 1px dashed var(--ink-3); border-radius: var(--r-2); display: grid; gap: 12px; justify-items: start; }
.empty p, .failed p { margin: 0; }
.failed { color: var(--danger); }
.btn { display: inline-block; text-decoration: none; border: 1.5px solid var(--ink); background: var(--card); color: var(--ink); padding: 8px 14px; border-radius: var(--r-2); cursor: pointer; }
.btn:active { transform: scale(0.97); }
</style>
