<script setup lang="ts">
// A rod that shows how far something is. It takes the colour of its length, so it changes on the
// way, or keeps one colour when `rod` is set.
import { computed } from "vue";
const { part, label, rod } = defineProps<{ /** 0 to 1. */ part: number; label: string; rod?: number }>();
const colour = computed(() => rod ?? Math.min(10, Math.max(1, Math.ceil(part * 10))));
</script>

<template>
  <svg class="grow" :class="`rod-${colour}`" height="18" role="img" :aria-label="label">
    <rect class="ground" width="100%" height="18" rx="2" />
    <rect class="fill" :width="`${Math.min(1, part) * 100}%`" height="18" rx="2" />
    <line v-for="n in 9" :key="n" :class="{ past: n / 10 < part }" :x1="`${n * 10}%`" :x2="`${n * 10}%`" y1="0" y2="7" />
  </svg>
</template>

<style scoped>
.grow { width: 100%; }
.ground { fill: #fff; stroke: var(--line-2); stroke-width: 2; }
.fill { fill: var(--rod); transition: width 420ms var(--out), fill var(--move); }
line { stroke: var(--line-2); }
.past { stroke: var(--on); stroke-opacity: 0.6; }
</style>
