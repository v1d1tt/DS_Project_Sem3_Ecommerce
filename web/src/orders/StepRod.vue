<script setup lang="ts">
// The way of an order as one rod. It grows with each step, in the colour of the largest thing in the order.
import { computed } from "vue";
import { largest } from "../cart/lines";
import type { Order } from "../engine/types";
import GrowRod from "../parts/GrowRod.vue";
import { timeText } from "../shop/format";
import { STEP_NAMES, WAY } from "./steps";

const { order, small = false } = defineProps<{ order: Order; small?: boolean }>();
const at = computed(() => WAY.indexOf(order.step));
const steps = computed(() => (at.value >= 0
  ? WAY.map((step) => ({ step, time: order.steps.find((s) => s.step === step)?.at }))
  : order.steps.map((s) => ({ step: s.step, time: s.at as number | undefined }))));
const part = computed(() => (at.value >= 0 ? (at.value + 1) / WAY.length : 1));
</script>

<template>
  <div class="way" :class="{ small, off: order.step === 'cancelled' }">
    <GrowRod :part="part" :rod="largest(order.lines)" :label="at >= 0 ? `${STEP_NAMES[order.step]}, step ${at + 1} of ${WAY.length}` : STEP_NAMES[order.step]" />
    <ol v-if="!small" :class="`of-${steps.length}`">
      <li v-for="s in steps" :key="`${s.step}${s.time}`" :class="{ done: s.time, now: s.step === order.step }" :aria-current="s.step === order.step ? 'step' : undefined">
        <span class="name">{{ STEP_NAMES[s.step] }}</span><span v-if="s.time" class="time num">{{ timeText(s.time) }}</span>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.way { display: grid; gap: 0.75rem; }
.off :deep(.fill) { fill: var(--line-2); }
ol { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
li { display: grid; justify-items: end; align-content: start; text-align: right; color: var(--soft); font-size: var(--t-2); line-height: 1.35; padding-left: 0.5rem; }
.done { color: var(--ink); }
.name { font-weight: 650; }
.now .name { font-weight: 800; }
@media (max-width: 40rem) {
  ol { grid-auto-flow: row; gap: 0.5rem; }
  li { grid-template-columns: 1fr auto; justify-items: start; text-align: left; padding: 0; }
}
</style>
