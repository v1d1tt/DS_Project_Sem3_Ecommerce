<script setup lang="ts">
// The coloured head of a page. The colour is the size class of what stands in it.
import Standing from "./Standing.vue";
import type { StandingRow } from "../shop/catalogue";

defineProps<{ rod: number; title: string; line?: string; low?: boolean; /** Things at one scale, and a shorter row for phones. */ row?: StandingRow; pair?: StandingRow }>();
</script>

<template>
  <header class="head" :class="[`rod-${rod}`, { low }]">
    <div class="wrap">
      <div class="text">
        <slot name="before" />
        <h1><slot name="title">{{ title }}</slot></h1>
        <p v-if="line" class="line">{{ line }}</p>
        <slot />
      </div>
      <Standing v-if="row?.items.length" data-asks class="goods" :class="{ all: pair?.items.length }" :row="row" />
      <Standing v-if="pair?.items.length" data-asks class="goods pair" :row="pair" />
    </div>
  </header>
</template>

<style scoped>
.head { background: var(--rod); color: var(--on); }
.wrap { display: flex; justify-content: space-between; gap: 2rem; min-height: clamp(11rem, 19vw, 17.5rem); }
.low .wrap { min-height: clamp(8.5rem, 13vw, 12rem); }
.text { align-self: center; padding-block: 1.25rem; min-width: 0; }
.head :deep(.crumbs ol) { color: inherit; }
.head :deep(.crumbs a:hover) { color: inherit; }
.head :deep(.crumbs li + li::before) { border-color: currentcolor; opacity: 0.7; }
h1 { font-size: clamp(2.125rem, 1.2rem + 3.6vw, 4.25rem); font-weight: 800; letter-spacing: -0.03em; line-height: 0.98; overflow-wrap: anywhere; }
.low h1 { font-size: clamp(2rem, 1.3rem + 2.6vw, 3.375rem); }
.line { margin-top: 0.75rem; max-width: 27rem; font-size: var(--t-4); overflow-wrap: anywhere; }
.goods { flex: 0 1 52%; min-width: 0; align-self: flex-end; height: clamp(9rem, 17vw, 15.75rem); }
.low .goods { height: clamp(7rem, 11vw, 10.25rem); }
.pair { display: none; }
@media (max-width: 48rem) {
  .wrap { gap: 0.75rem; min-height: 9.5rem; }
  .low .wrap { min-height: 7rem; }
  .line { font-size: var(--t-3); }
  .text { flex: 1; }
  .goods { flex: 0 0 38%; height: 7rem; }
  .low .goods { height: 5.25rem; }
  .all { display: none; }
  .pair { display: block; }
}
</style>
