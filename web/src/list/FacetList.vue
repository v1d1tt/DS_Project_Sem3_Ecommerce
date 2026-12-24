<script setup lang="ts">
// Values to tick, each with the number of products it would show.
import { computed, ref } from "vue";
import Stars from "../parts/Stars.vue";
import type { Facet } from "../engine/types";
import { classText } from "../shop/format";

const { facet } = defineProps<{ facet: Facet }>();
const emit = defineEmits<{ flip: [id: string] }>();
const FIRST = 7;
const all = ref(false);
const long = computed(() => facet.kind === "list" && facet.values.length > FIRST + 1);
const values = computed(() => (long.value && !all.value ? facet.values.filter((v, i) => i < FIRST || v.on) : facet.values));
</script>

<template>
  <ul :class="facet.kind">
    <li v-for="v in values" :key="v.id">
      <label :class="[facet.kind === 'size' ? `rod-${v.id} len-${v.id}` : '', { on: v.on, none: !v.count && !v.on }]">
        <input type="checkbox" :checked="v.on" @change="emit('flip', v.id)" />
        <template v-if="facet.kind === 'size'"><span class="bar" aria-hidden="true"></span><span>{{ classText(Number(v.id)) }}</span></template>
        <template v-else-if="facet.kind === 'colour'"><svg class="swatch" width="22" height="16" viewBox="0 0 22 16" aria-hidden="true"><rect x=".5" y=".5" width="21" height="15" rx="2" :fill="v.swatch ?? '#fff'" stroke="#1d1a22" stroke-opacity=".28" /></svg><span>{{ v.name }}</span></template>
        <template v-else-if="facet.id === 'rating'"><Stars :rating="Number(v.id)" :size="15" /><span>and up</span></template>
        <span v-else>{{ v.name }}</span>
        <span class="num count">{{ v.count }}</span>
      </label>
    </li>
  </ul>
  <button v-if="long" type="button" class="link small" :aria-expanded="all" @click="all = !all">{{ all ? "Show fewer" : `Show all ${facet.values.length}` }}</button>
</template>

<style scoped>
label { display: flex; align-items: center; gap: 0.625rem; min-height: var(--tap-row); cursor: pointer; line-height: 1.25; }
label:hover > span { text-decoration: underline; text-underline-offset: 0.2em; }
input { flex: none; appearance: none; width: 1.25rem; height: 1.25rem; margin: 0; border: 2px solid var(--line-2); border-radius: 2px; background: #fff; display: grid; place-items: center; }
label:hover input { border-color: var(--ink); }
input:checked { background: var(--ink); border-color: var(--ink); }
input:checked::after { content: ""; width: 0.375rem; height: 0.6875rem; border: solid #fff; border-width: 0 2px 2px 0; transform: translateY(-1px) rotate(45deg); }
.on { font-weight: 700; }
.none { color: var(--soft); }
.count { margin-left: auto; color: var(--soft); font-size: var(--t-2); font-weight: 400; text-decoration: none !important; }
.swatch { flex: none; }
.colour { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 1.125rem; }
.colour label { gap: 0.5rem; }
.size .bar { flex: none; height: 0.75rem; width: calc(var(--len) * 0.5rem); border-radius: 1.5px; background: var(--rod); }
.size .rod-1 .bar { box-shadow: inset 0 0 0 1px var(--deep); }
.size label { min-height: 1.875rem; gap: 0.5rem; }
</style>
