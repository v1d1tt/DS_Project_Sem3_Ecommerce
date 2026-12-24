<script setup lang="ts">
// Stars are drawn as one row (the symbol in App.vue), and a second row in ink that ends at the rating.
import { computed } from "vue";
import { plural } from "../shop/format";

const { rating, count, size = 16 } = defineProps<{ rating: number; count?: number; size?: number }>();
/** Rounded to half a star: a thinner slice looks like a fault. */
const fill = computed(() => { const half = Math.round(rating * 2) / 2; return Math.floor(half) * 18 + (half % 1) * 16; });
</script>

<template>
  <span class="stars" role="img" :aria-label="`${rating} out of 5 stars${count === undefined ? '' : `, ${plural(count, 'rating')}`}`">
    <svg :width="size * 5.5" :height="size" viewBox="0 0 88 16" aria-hidden="true"><use href="#stars" /><svg :width="fill" height="16"><use href="#stars" /></svg></svg>
    <span v-if="count !== undefined" class="num count">{{ count }}</span>
  </span>
</template>

<style scoped>
.stars { flex: none; display: inline-flex; align-items: center; gap: 0.375rem; color: var(--ink); }
svg { fill: var(--line); }
svg svg { fill: var(--ink); }
.count { font-size: var(--t-2); color: var(--soft); }
</style>
