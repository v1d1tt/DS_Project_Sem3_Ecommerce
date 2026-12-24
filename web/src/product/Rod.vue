<script setup lang="ts">
// A measuring rod in a drawing. It lies along a side, has marks, and its colour is the size class of its length.
import { computed } from "vue";
import { classOf } from "../shop/catalogue";
import { units } from "../shop/prefs";

const { x, y, mm, px, up = false, label } = defineProps<{ x: number; y: number; /** Real length. */ mm: number; /** Pixels in one mm. */ px: number; up?: boolean; label: string }>();
const THICK = 14;
const long = computed(() => mm * px);
/** Marks at whole centimetres or inches, or at the next larger step that leaves room between them. */
const marks = computed(() => {
  const steps = units.value === "cm" ? [1, 10, 50, 100, 500, 1000] : [2.54, 25.4, 127, 304.8, 1524];
  const step = steps.find((s) => s * px >= 7);
  return step ? Array.from({ length: Math.ceil(mm / step) - 1 }, (_, i) => (i + 1) * step * px) : [];
});
</script>

<template>
  <g class="measure" :class="[`rod-${classOf(mm)}`, { up }]" :transform="`translate(${x} ${y})`">
    <g class="grow">
      <rect :x="0" :y="up ? -long : 0" :width="up ? THICK : long" :height="up ? long : THICK" rx="2" />
      <path :d="marks.map((m) => (up ? `M0 ${-m}h${THICK / 2}` : `M${m} 0v${THICK / 2}`)).join('')" />
    </g>
    <text v-if="up" :transform="`translate(-9 ${-long / 2}) rotate(-90)`" text-anchor="middle">{{ label }}</text>
    <text v-else :x="long / 2" :y="THICK + 20" text-anchor="middle">{{ label }}</text>
  </g>
</template>

<style scoped>
rect { fill: var(--rod); }
.rod-1 rect { stroke: var(--deep); }
path { stroke: var(--on); stroke-opacity: 0.6; stroke-width: 1; }
text { font-size: 1rem; font-weight: 750; fill: var(--ink); font-variant-numeric: tabular-nums; }
.grow { transform-origin: 0 0; animation: across 480ms var(--out) backwards; }
.up .grow { animation-name: upward; }
text { animation: show 200ms 260ms backwards; }
@keyframes across { from { transform: scaleX(0); } }
@keyframes upward { from { transform: scaleY(0); } }
@keyframes show { from { opacity: 0; } }
</style>
