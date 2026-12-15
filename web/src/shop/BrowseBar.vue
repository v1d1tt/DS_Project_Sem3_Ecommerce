<script setup lang="ts">
// Sort select and a linked two-ended price range, in whole dollars.
// `min` and `max` are null while they sit on the shop's lowest and highest price.
import { computed } from "vue";
import type { Sort } from "../engine/protocol";
import { SORTS } from "./browse";

const props = defineProps<{ lo: number; hi: number; summary: string; active: boolean }>();
const emit = defineEmits<{ reset: [] }>();
const sort = defineModel<Sort>("sort", { required: true });
const min = defineModel<number | null>("min", { required: true });
const max = defineModel<number | null>("max", { required: true });

const minNow = computed(() => min.value ?? props.lo);
const maxNow = computed(() => max.value ?? props.hi);

// The two ends are linked: pulling one past the other pushes the other along.
function setMin(v: number) {
  if (v > maxNow.value) max.value = v >= props.hi ? null : v;
  min.value = v <= props.lo ? null : v;
}
function setMax(v: number) {
  if (v < minNow.value) min.value = v <= props.lo ? null : v;
  max.value = v >= props.hi ? null : v;
}
</script>

<template>
  <div class="bar">
    <div class="sort">
      <label for="sort">Sort</label>
      <select id="sort" v-model="sort">
        <option v-for="s in SORTS" :key="s.value" :value="s.value">{{ s.label }}</option>
      </select>
    </div>

    <div class="range">
      <div class="end">
        <label for="min">Lowest price <output class="num" for="min">${{ minNow }}</output></label>
        <input id="min" type="range" :min="lo" :max="hi" step="1" :value="minNow" @input="setMin(Number(($event.target as HTMLInputElement).value))" />
      </div>
      <div class="end">
        <label for="max">Highest price <output class="num" for="max">${{ maxNow }}</output></label>
        <input id="max" type="range" :min="lo" :max="hi" step="1" :value="maxNow" @input="setMax(Number(($event.target as HTMLInputElement).value))" />
      </div>
    </div>

    <p class="summary num" data-testid="browse-summary" aria-live="polite">
      {{ summary }}
      <button v-if="active" type="button" class="reset" @click="emit('reset')">Reset sort and prices</button>
    </p>
  </div>
</template>

<style scoped>
.bar { display: grid; grid-template-columns: minmax(150px, 220px) minmax(0, 1fr); gap: 10px 24px; align-items: start; padding: 12px 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
label { display: flex; justify-content: space-between; gap: 8px; font-size: 14px; font-weight: 600; margin-bottom: 4px; }
output { font-weight: 400; color: var(--ink-2); }
select { width: 100%; padding: 8px 10px; border: 1.5px solid var(--ink); border-radius: var(--r-2); background: var(--card); }
.range { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px 20px; }
input[type="range"] { width: 100%; margin: 0; accent-color: var(--ink); height: 28px; }
.summary { grid-column: 1 / -1; margin: 0; font-size: 14px; color: var(--ink-2); display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: baseline; min-height: 1.5em; }
.reset { background: none; border: 0; padding: 0; color: var(--signal); text-decoration: underline; cursor: pointer; font-size: 14px; }
.reset:active { transform: scale(0.97); }

@media (max-width: 560px) {
  .bar { grid-template-columns: minmax(0, 1fr); }
}
</style>
