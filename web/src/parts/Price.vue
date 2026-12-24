<script setup lang="ts">
import { money } from "../shop/format";
/** The old price less the new one. Whole dollars, as people say it. */
const saved = (was: number, price: number) => money(was - price).replace(".00", "");
defineProps<{ price: number; was: number | null; from?: boolean; big?: boolean }>();
</script>

<template>
  <span class="price num" :class="{ big }">
    <span v-if="from" class="from">from</span>
    <span class="now">{{ money(price) }}</span>
    <template v-if="was"><span class="hide">, was </span><s class="was">{{ money(was) }}</s><span class="hide">, </span><span class="save">Save {{ saved(was, price) }}</span></template>
  </span>
</template>

<style scoped>
.price { display: inline-flex; align-items: baseline; flex-wrap: wrap; gap: 0 0.4rem; font-size: var(--t-4); line-height: 1.2; }
.now { font-weight: 750; }
.from, .was { font-size: var(--t-2); color: var(--soft); }
.save { font-size: var(--t-2); font-weight: 650; color: var(--bad); white-space: nowrap; }
.big { font-size: var(--t-6); }
.big .from, .big .was, .big .save { font-size: var(--t-3); }
</style>
