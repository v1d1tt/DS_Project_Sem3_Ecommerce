<script setup lang="ts">
// Money of each day as columns. Pointing at a day, or the arrow keys, read it out above the chart.
import { computed, ref } from "vue";
import type { Desk } from "../engine/types";
import { dayText, plural } from "../shop/format";
import { dollars } from "./sums";

const { days, last } = defineProps<{ days: Desk["days"]; /** So many days at the end stand out. */ last: number }>();
const HIGH = 220;
const now = Date.now();
/** At least $100, so that days without orders have a scale too. */
const top = computed(() => Math.max(100_00, ...days.map((d) => d.revenue)) * 1.04);
/** Lines at round amounts: 1, 2 or 5 with zeros, at most four of them. */
const lines = computed(() => {
  const rough = top.value / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough)!;
  return Array.from({ length: Math.floor(top.value / step) + 1 }, (_, i) => i * step);
});
const y = (cents: number) => HIGH - (cents / top.value) * HIGH;
const x = (i: number) => `${((i + 0.5) / days.length) * 100}%`;
const nameOf = (ago: number) => (ago === 0 ? "Today" : dayText(now - ago * 86_400_000));

const at = ref<number | null>(null);
const shown = computed(() => at.value ?? days.length - 1);
const text = computed(() => { const d = days[shown.value]!; return `${nameOf(d.ago)}: ${dollars(d.revenue)} from ${plural(d.orders, "order")}, ${plural(d.units, "thing")}`; });
function point(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect();
  at.value = Math.min(days.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * days.length)));
}
function key(event: KeyboardEvent) {
  const to = { ArrowLeft: shown.value - 1, ArrowRight: shown.value + 1, Home: 0, End: days.length - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  at.value = Math.min(days.length - 1, Math.max(0, to));
}
</script>

<template>
  <figure>
    <p class="read num">{{ text }}</p>
    <div class="plot">
      <svg
        class="days" :height="HIGH" role="slider" tabindex="0" aria-label="Sales of each day" aria-valuemin="0" :aria-valuemax="days.length - 1" :aria-valuenow="shown" :aria-valuetext="text"
        @pointermove="point" @pointerdown="point" @pointerleave="at = null" @keydown="key" @blur="at = null"
      >
        <line v-for="l in lines" :key="l" x1="0" x2="100%" :y1="y(l)" :y2="y(l)" />
        <g v-for="(d, i) in days" :key="d.ago" :class="{ now: i >= days.length - last, on: i === at }">
          <rect class="slot" :x="`${(i / days.length) * 100}%`" y="0" :width="`${100 / days.length}%`" :height="HIGH" />
          <rect class="bar" :x="x(i)" :y="y(d.revenue)" :height="HIGH - y(d.revenue) + 4" rx="3" />
        </g>
      </svg>
      <svg class="scale num" :height="HIGH" aria-hidden="true"><text v-for="l in lines.slice(1)" :key="l" x="0" :y="y(l) + 4">{{ dollars(l) }}</text></svg>
      <svg class="names num" height="24" aria-hidden="true"><text v-for="(d, i) in days" v-show="d.ago % 7 === 0" :key="d.ago" :x="d.ago ? x(i) : '100%'" y="18" :text-anchor="d.ago ? 'middle' : 'end'">{{ nameOf(d.ago).replace(/^\w+,\s/, "") }}</text></svg>
    </div>
    <details>
      <summary>Show the numbers</summary>
      <table class="num">
        <thead><tr><th scope="col">Day</th><th scope="col">Orders</th><th scope="col">Things</th><th scope="col">Sales</th></tr></thead>
        <tbody><tr v-for="d in [...days].reverse()" :key="d.ago"><th scope="row">{{ nameOf(d.ago) }}</th><td>{{ d.orders }}</td><td>{{ d.units }}</td><td>{{ dollars(d.revenue) }}</td></tr></tbody>
      </table>
    </details>
  </figure>
</template>

<style scoped>
.read { font-weight: 650; min-height: 1.5rem; margin-bottom: 0.75rem; }
.plot { display: grid; grid-template-columns: 3.5rem minmax(0, 1fr); }
.days { grid-area: 1 / 2; width: 100%; overflow: hidden; border-bottom: 2px solid var(--ink); touch-action: pan-y; cursor: crosshair; border-radius: 0; }
.scale { grid-area: 1 / 1; width: 100%; overflow: visible; }
.names { grid-column: 2; width: 100%; overflow: visible; }
text { font-size: var(--t-1); fill: var(--soft); }
line { stroke: var(--line); }
.slot { fill: transparent; }
.on .slot { fill: var(--wash-5); }
.bar { fill: #928c9e; width: min(24px, 2.4%); transform-box: fill-box; transform: translateX(-50%); }
.now .bar { fill: var(--ink); }
summary { width: max-content; margin-top: 0.75rem; font-weight: 650; text-decoration: underline; text-underline-offset: 0.22em; }
table { margin-top: 1rem; min-width: min(100%, 28rem); }
th, td { text-align: right; padding: 0.375rem 0 0.375rem 1.5rem; border-top: 1px solid var(--line); }
th:first-child { text-align: left; padding-left: 0; }
thead th { border: 0; font-size: var(--t-2); color: var(--soft); }
</style>
