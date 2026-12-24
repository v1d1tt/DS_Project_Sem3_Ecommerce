<script setup lang="ts">
// A range with two handles over small bars that show where the products are, and two fields for exact limits.
import { computed, ref, watch } from "vue";
import type { Facet } from "../engine/types";
import { units } from "../shop/prefs";
import { amount } from "./chips";

const { facet } = defineProps<{ facet: Facet }>();
const emit = defineEmits<{ pick: [from: number | null, to: number | null] }>();

const range = computed(() => facet.range!);
/** One step of a handle: a round number near a hundredth of the range. */
const step = computed(() => {
  const least = facet.unit === "cents" ? 100 : facet.unit === "mm" ? 10 : facet.unit === "ml" ? 50 : facet.unit === "g" ? 100 : 1;
  const wanted = (range.value.max - range.value.min) / 100;
  return [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].map((n) => n * least).find((n) => n >= wanted) ?? least * 1000;
});
/** The scale also reaches limits that lie outside of all products. */
const min = computed(() => Math.floor(Math.min(range.value.min, range.value.from ?? Infinity, range.value.to ?? Infinity) / step.value) * step.value);
const max = computed(() => Math.ceil(Math.max(range.value.max, range.value.from ?? 0, range.value.to ?? 0) / step.value) * step.value);
const low = ref(0);
const high = ref(0);
watch(() => facet, () => { low.value = range.value.from ?? min.value; high.value = range.value.to ?? max.value; }, { immediate: true });

const most = computed(() => Math.max(1, ...range.value.bars));
/** The bars cover the products from the lowest to the highest value in equal steps. */
const bars = computed(() => {
  const all = Math.max(1, max.value - min.value);
  const wide = (range.value.max - range.value.min) / range.value.bars.length;
  return range.value.bars.map((n, i) => {
    const from = range.value.min + i * wide;
    return { x: ((from - min.value) / all) * 160 + 0.5, w: Math.max(2, (wide / all) * 160 - 1), high: n ? 4 + (n / most.value) * 32 : 0, on: from + wide > low.value && from < high.value };
  });
});

const slide = (which: "low" | "high", event: Event) => {
  const box = event.target as HTMLInputElement;
  const n = Number(box.value);
  if (which === "low") low.value = Math.min(n, high.value - step.value);
  else high.value = Math.max(n, low.value + step.value);
  box.value = String(which === "low" ? low.value : high.value);
};
const send = () => emit("pick", low.value <= min.value ? null : low.value, high.value >= max.value ? null : high.value);

/** How many base units one typed unit has. */
const factor = computed(() => (facet.unit === "cents" ? 100 : facet.unit === "mm" ? (units.value === "cm" ? 10 : 25.4) : facet.unit === "g" ? (units.value === "cm" ? 1000 : 453.592) : facet.unit === "ml" ? 1000 : 1));
const shown = (n: number) => String(Number((n / factor.value).toFixed(facet.unit === "mm" ? 1 : 2)));
const unit = computed(() => ({ cents: "$", mm: units.value, g: units.value === "cm" ? "kg" : "lb", ml: "L", "": "" })[facet.unit]);
function typed(which: "low" | "high", event: Event) {
  const box = event.target as HTMLInputElement;
  const n = parseFloat(box.value.replace(",", "."));
  const base = Number.isFinite(n) ? Math.round(n * factor.value) : which === "low" ? min.value : max.value;
  if (which === "low") low.value = Math.min(Math.max(min.value, base), high.value);
  else high.value = Math.max(Math.min(max.value, base), low.value);
  box.value = shown(which === "low" ? low.value : high.value);
  send();
}
</script>

<template>
  <div class="range" role="group" :aria-label="facet.name">
    <svg class="bars" viewBox="0 0 160 36" preserveAspectRatio="none" aria-hidden="true">
      <rect v-for="(b, i) in bars" :key="i" :x="b.x" :width="b.w" :y="36 - b.high" :height="b.high" :class="{ on: b.on }" />
    </svg>
    <div class="slide">
      <input type="range" :min="min" :max="max" :step="step" :value="low" :aria-label="`${facet.name}, lowest`" :aria-valuetext="amount(low, facet.unit)" @input="slide('low', $event)" @change="send" />
      <input type="range" :min="min" :max="max" :step="step" :value="high" :aria-label="`${facet.name}, highest`" :aria-valuetext="amount(high, facet.unit)" @input="slide('high', $event)" @change="send" />
    </div>
    <div class="fields">
      <label><span class="small">From</span><span class="with" :class="{ before: facet.unit === 'cents' }"><input class="input num" type="text" inputmode="decimal" autocomplete="off" :value="shown(low)" @change="typed('low', $event)" /><span class="unit">{{ unit }}</span></span></label>
      <label><span class="small">To</span><span class="with" :class="{ before: facet.unit === 'cents' }"><input class="input num" type="text" inputmode="decimal" autocomplete="off" :value="shown(high)" @change="typed('high', $event)" /><span class="unit">{{ unit }}</span></span></label>
    </div>
  </div>
</template>

<style scoped>
.bars { width: calc(100% - 1rem); height: 2.25rem; margin-inline: 0.5rem; }
.bars rect { fill: var(--line); }
.bars .on { fill: var(--ink); }
.slide { position: relative; height: 1.5rem; }
.slide::before { content: ""; position: absolute; left: 0.5rem; right: 0.5rem; top: 0; height: 2px; background: var(--ink); }
.slide input { position: absolute; left: 0; right: 0; top: -0.6875rem; width: 100%; height: 1.5rem; margin: 0; appearance: none; background: none; pointer-events: none; }
.slide input::-webkit-slider-thumb { appearance: none; pointer-events: auto; width: 1rem; height: 1.5rem; border-radius: var(--r); background: var(--ink); border: 2px solid #fff; cursor: grab; }
.slide input::-moz-range-thumb { pointer-events: auto; width: 0.75rem; height: 1.25rem; border-radius: var(--r); background: var(--ink); border: 2px solid #fff; cursor: grab; }
.slide input:focus-visible { outline: 0; box-shadow: none; }
.slide input:focus-visible::-webkit-slider-thumb { outline: 3px solid var(--ink); outline-offset: 2px; }
.slide input:focus-visible::-moz-range-thumb { outline: 3px solid var(--ink); outline-offset: 2px; }
.fields { display: grid; grid-template-columns: 1fr 1fr; gap: 0.625rem; }
.fields label { display: grid; gap: 0.125rem; }
.with { position: relative; display: block; }
.input { min-height: var(--tap); padding-right: 2rem; }
.unit { position: absolute; right: 0.625rem; top: 50%; transform: translateY(-50%); color: var(--soft); font-size: var(--t-2); pointer-events: none; }
.before .input { padding-right: 0.5rem; padding-left: 1.5rem; }
.before .unit { right: auto; left: 0.625rem; }
</style>
