<script setup lang="ts">
// The rod of a product: its colour and length give the size class, the text gives the measure.
import { length } from "../shop/format";
defineProps<{ rod: number; mm: number }>();
</script>

<template>
  <span class="size" :class="[`rod-${rod}`, `len-${rod}`]">
    <span class="bar" aria-hidden="true"></span>
    <span class="num text">{{ length(mm) }}</span>
  </span>
</template>

<style scoped>
.size { display: flex; align-items: center; gap: 0.5rem; }
.bar { height: 0.5rem; width: calc(var(--len) * 6.6%); min-width: 0.5rem; border-radius: 1.5px; background: var(--rod); }
.rod-1 .bar { box-shadow: inset 0 0 0 1px var(--deep); }
.text { font-size: var(--t-1); font-weight: 650; line-height: 1; white-space: nowrap; }
</style>
