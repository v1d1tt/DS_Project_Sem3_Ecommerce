<script setup lang="ts">
// A page to read: a head, white without products, a list of its parts, and the text.
import PageHead from "./PageHead.vue";
import type { StandingRow } from "../shop/catalogue";
defineProps<{ rod?: number; title: string; line?: string; parts?: { id: string; name: string }[]; row?: StandingRow; pair?: StandingRow }>();
</script>

<template>
  <div>
    <PageHead :rod="rod" :title="title" :line="line" low :row="row" :pair="pair" :stairs="!row"><slot name="head" /></PageHead>
    <div class="wrap page" :class="{ alone: !parts }">
      <nav v-if="parts" aria-label="On this page"><ul><li v-for="p in parts" :key="p.id"><a :href="`#${p.id}`">{{ p.name }}</a></li></ul></nav>
      <article><slot /></article>
    </div>
  </div>
</template>

<style scoped>
.page { display: grid; grid-template-columns: 13rem minmax(0, 1fr); gap: 2rem clamp(2rem, 6vw, 6rem); align-items: start; margin-top: clamp(2rem, 4vw, 3.5rem); }
.alone { grid-template-columns: minmax(0, 1fr); }
nav { position: sticky; top: 1.5rem; }
nav a { display: flex; align-items: center; min-height: var(--tap-row); font-weight: 650; text-decoration: none; }
nav a:hover { text-decoration: underline; }
article { display: grid; gap: clamp(2rem, 3vw, 2.75rem); }
@media (max-width: 52rem) {
  .page { grid-template-columns: minmax(0, 1fr); margin-top: 1.25rem; }
  nav { position: static; overflow-x: auto; scrollbar-width: none; margin-inline: calc(var(--side) * -1); padding-inline: var(--side); }
  nav ul { display: flex; gap: 1.25rem; }
  nav a { white-space: nowrap; font-size: var(--t-2); }
}
</style>

<style>
/* The text of these pages comes from other files, so its style is not scoped. */
.prose { display: grid; gap: 0.875rem; }
.prose > * { max-width: 42rem; }
/* About 75 characters in a line. */
.prose > p, .prose > ul:not([class]), .prose > ol:not([class]) { max-width: 34rem; }
.prose > .full { max-width: none; }
.prose h2 { margin-bottom: 0.25rem; }
.prose h3 { margin-top: 0.75rem; }
.prose ul:not([class]), .prose ol:not([class]) { display: grid; gap: 0.375rem; padding-left: 1.25rem; }
.prose ul:not([class]) { list-style: square; }
.prose ol:not([class]) { list-style: decimal; }
.prose li::marker { color: var(--soft); font-weight: 700; }
.prose .table { overflow-x: auto; }
.prose table { width: 100%; }
.prose th, .prose td { text-align: left; padding: 0.625rem 1.25rem 0.625rem 0; border-top: 1px solid var(--line); vertical-align: top; }
.prose td.num { white-space: nowrap; }
.prose thead th { border-top: 0; font-size: var(--t-2); color: var(--soft); font-weight: 650; }
.prose tbody th { font-weight: 700; }
/* On a wide screen the headings stand at the left and the answers beside them. */
@media (min-width: 70rem) {
  article > .prose { grid-template-columns: minmax(0, 1fr) minmax(0, 42rem); column-gap: 2rem; }
  article > .prose + .prose { padding-top: clamp(2rem, 3vw, 2.75rem); border-top: 1px solid var(--line); }
  article > .prose > * { grid-column: 2; }
  article > .prose > h2 { grid-column: 1; }
  article > .prose > h2, article > .prose > h2 + * { grid-row: 1; align-self: first baseline; }
  article > .prose > .wide { grid-column: 1 / -1; max-width: none; }
}
</style>
