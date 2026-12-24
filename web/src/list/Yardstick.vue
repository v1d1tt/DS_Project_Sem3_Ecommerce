<script setup lang="ts">
// The measuring stick beside a shelf. Its colours are the size classes, so the colour at the top
// of a product tells its class.
import { computed } from "vue";
import { store } from "../shop/catalogue";
import { length } from "../shop/format";

const { high, scale } = defineProps<{ /** Height in mm. */ high: number; /** Pixels in one mm. */ scale: number }>();

const parts = computed(() => {
  const out: { rod: number; from: number; to: number }[] = [];
  let from = 0;
  for (const c of store.sizeClasses) {
    const to = Math.min(c.mm ?? Infinity, high);
    if (to > from) out.push({ rod: c.id, from, to });
    from = to;
    if (to >= high) break;
  }
  return out;
});
/** Labels at the ends of the parts, when there is room for them. */
const labels = computed(() => {
  let last = Infinity;
  const out: { y: number; text: string }[] = [];
  for (const p of [...parts.value].reverse()) {
    if (p.to === high && !store.sizeClasses.some((c) => c.mm === high)) continue;
    const y = p.to * scale;
    if (last - y < 18 || y < 14) continue;
    out.push({ y, text: length(p.to) });
    last = y;
  }
  return out;
});
</script>

<template>
  <svg class="stick" width="68" :height="high * scale" aria-hidden="true">
    <rect v-for="p in parts" :key="p.rod" :class="`rod-${p.rod}`" x="0" :y="(high - p.to) * scale" width="10" :height="Math.max(1, (p.to - p.from) * scale - 1)" />
    <g v-for="l in labels" :key="l.y"><path :d="`M12 ${high * scale - l.y + 0.5}h6`" /><text class="num" x="21" :y="Math.max(11, high * scale - l.y + 4)">{{ l.text }}</text></g>
  </svg>
</template>

<style scoped>
.stick { display: block; overflow: visible; flex: none; }
rect { fill: var(--rod); }
.rod-1 { stroke: var(--deep); stroke-width: 1; }
path { stroke: var(--soft); }
text { font-size: 0.75rem; font-weight: 650; fill: var(--soft); }
</style>
