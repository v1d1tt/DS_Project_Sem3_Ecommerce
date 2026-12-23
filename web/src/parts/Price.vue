<script setup lang="ts">
import { money } from "../shop/format";
defineProps<{ price: number; was: number | null; from?: boolean; big?: boolean }>();
</script>

<template>
  <span class="price num" :class="{ big, deal: was }">
    <span v-if="from" class="from">from</span>
    <span class="now">{{ money(price) }}</span>
    <template v-if="was"><span class="hide">, was </span><s class="was">{{ money(was) }}</s></template>
  </span>
</template>

<style scoped>
.price { display: inline-flex; align-items: baseline; flex-wrap: wrap; gap: 0 0.4rem; font-size: var(--t-4); line-height: 1.2; }
.now { font-weight: 750; }
.deal .now { background: var(--rod-2); color: #fff; padding: 0.05em 0.35em; border-radius: var(--r); }
.from, .was { font-size: var(--t-2); color: var(--soft); }
.big { font-size: var(--t-6); }
.big .from, .big .was { font-size: var(--t-3); }
</style>
