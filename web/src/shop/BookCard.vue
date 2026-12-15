<script setup lang="ts">
import { RouterLink } from "vue-router";
import type { Book } from "../engine/protocol";
import BookCover from "./BookCover.vue";
import { formatPrice } from "./catalog";

defineProps<{ book: Book }>();
</script>

<template>
  <article class="card">
    <BookCover :book="book" aria-hidden="true" />
    <h3 class="title"><RouterLink class="link" :to="`/book/${book.id}`">{{ book.title }}</RouterLink></h3>
    <p class="by">{{ book.author }}<template v-if="book.translator">, tr. {{ book.translator }}</template></p>
    <p class="meta">
      <span class="num price">{{ formatPrice(book.price_cents) }}</span>
      <span class="fmt">{{ book.format }} · {{ book.edition_year }}</span>
    </p>
  </article>
</template>

<style scoped>
.card { position: relative; display: grid; gap: 6px; align-content: start; }
/* The title link covers the whole card, so the whole card is clickable and focusable. */
.link { text-decoration: none; }
.link::after { content: ""; position: absolute; inset: -6px; border-radius: var(--r-2); }
.link:focus-visible { outline: none; }
.link:focus-visible::after { outline: 2px solid var(--signal); outline-offset: 0; }
.card :deep(.cover) { transition: transform 180ms cubic-bezier(0.2, 0.7, 0.2, 1), box-shadow 180ms; }
.card:hover :deep(.cover) { transform: translateY(-3px); }
.title { font-family: var(--serif); font-size: 16px; font-weight: 600; margin-top: 6px; }
.by { margin: 0; font-size: 13px; color: var(--ink-2); overflow-wrap: anywhere; }
.meta { margin: 0; display: flex; justify-content: space-between; gap: 8px; font-size: 13px; }
.price { font-weight: 600; }
.fmt { color: var(--ink-3); }
</style>
