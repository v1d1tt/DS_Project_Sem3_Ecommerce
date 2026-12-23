<script setup lang="ts">
// The things of an order and the box they go in, on one floor at one scale. In cm.
import { computed } from "vue";
import { standing } from "../cart/lines";
import type { Line } from "../engine/types";
import type { Box } from "./boxes";

const { lines, box } = defineProps<{ lines: Line[]; box: Box | null }>();
const row = computed(() => standing(lines, 5, box ? 2.4 : 3.4));
const carton = computed(() => {
  if (!box) return null;
  const [w, h] = [box.w / 10, box.h / 10];
  const flap = Math.min(w * 0.2, 14);
  return { w, h, flap, x: row.value.w + flap + Math.max(4, w * 0.12), top: h + flap * 0.62, ticks: Array.from({ length: Math.ceil(w / 10) - 1 }, (_, i) => (i + 1) * 10) };
});
const view = computed(() => {
  const c = carton.value;
  const w = c ? c.x + c.w + c.flap : row.value.w;
  const h = Math.max(row.value.h, c?.top ?? 0) * 1.02;
  return `0 ${-h} ${w} ${h}`;
});
</script>

<template>
  <svg class="drawing" :viewBox="view" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <image v-for="i in row.items" :key="i.src" :href="`${i.src}-s.avif`" :x="i.x" :y="i.y" :width="i.w" :height="i.h" />
    <g v-if="carton" class="carton" :transform="`translate(${carton.x} ${-carton.h})`">
      <path :d="`M0 0l${-carton.flap} ${-carton.flap * 0.62}M${carton.w} 0l${carton.flap} ${-carton.flap * 0.62}`" />
      <rect :width="carton.w" :height="carton.h" />
      <path v-for="t in carton.ticks" :key="t" class="tick" :d="`M${t} 0v${Math.min(2.4, carton.h * 0.3)}`" />
    </g>
  </svg>
</template>

<style scoped>
.drawing { width: 100%; height: 100%; overflow: visible; }
.carton rect { fill: #fff; stroke: var(--ink); stroke-width: 2.5; vector-effect: non-scaling-stroke; }
.carton path { fill: none; stroke: var(--ink); stroke-width: 2.5; vector-effect: non-scaling-stroke; }
.carton .tick { stroke-width: 1.5; }
@media (max-width: 48rem) { .drawing { height: auto; max-height: 15rem; } }
.rod-7 .carton rect, .rod-7 .carton path:not(.tick) { stroke: #fff; }
</style>
