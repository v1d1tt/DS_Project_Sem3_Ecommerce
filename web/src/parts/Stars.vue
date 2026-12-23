<script setup lang="ts">
// Stars are drawn as one row that a clip fills up to the rating.
import { computed } from "vue";

const { rating, count, size = 16 } = defineProps<{ rating: number; count?: number; size?: number }>();
/** Rounded to half a star: a thinner slice looks like a fault. */
const half = computed(() => Math.round(rating * 2) / 2);
const id = computed(() => `s${half.value * 10}`);
const fill = computed(() => Math.floor(half.value) * 18 + (half.value % 1) * 16);
const STAR = "M8 .8l2.2 4.7 5.1.6-3.8 3.5 1 5L8 12.1 3.5 14.6l1-5L.7 6.1l5.1-.6z";
</script>

<template>
  <span class="stars" role="img" :aria-label="`${rating} out of 5 stars${count === undefined ? '' : `, ${count} reviews`}`">
    <svg :width="size * 5.5" :height="size" viewBox="0 0 88 16" aria-hidden="true">
      <defs><clipPath :id="id"><rect :width="fill" height="16" /></clipPath></defs>
      <g class="off"><path v-for="n in 5" :key="n" :d="STAR" :transform="`translate(${(n - 1) * 18})`" /></g>
      <g :clip-path="`url(#${id})`"><path v-for="n in 5" :key="n" :d="STAR" :transform="`translate(${(n - 1) * 18})`" /></g>
    </svg>
    <span v-if="count !== undefined" class="num count">{{ count }}</span>
  </span>
</template>

<style scoped>
.stars { display: inline-flex; align-items: center; gap: 0.375rem; color: var(--ink); }
.off { fill: var(--line); }
.stars svg > g:last-child { fill: var(--ink); }
.count { font-size: var(--t-2); color: var(--soft); }
</style>
