<script setup lang="ts">
import { computed } from "vue";
import type { Step } from "../engine/protocol";

const props = defineProps<{ steps: Step[] }>();
const SHOWN = 60;
const shown = computed(() => props.steps.slice(0, SHOWN));
</script>

<template>
  <ol class="log mono" aria-label="Steps">
    <li v-for="(s, i) in shown" :key="i" :class="s.action">
      <span class="i num">{{ String(i + 1).padStart(3, " ") }}</span>
      <span class="a">{{ s.action }}</span>
      <span class="n num">#{{ s.node }}</span>
      <span class="l">{{ s.label }}</span>
    </li>
    <li v-if="steps.length > SHOWN" class="more">… {{ steps.length - SHOWN }} more steps</li>
  </ol>
</template>

<style scoped>
.log { list-style: none; margin: 0; padding: 0; font-size: 12px; line-height: 1.7; max-height: 260px; overflow: auto; }
li { display: grid; grid-template-columns: 3ch 9ch 6ch 1fr; gap: 8px; white-space: pre; }
.i { color: var(--ink-3); }
.n { color: var(--ink-3); }
.l { overflow: hidden; text-overflow: ellipsis; }
.walk .a, .best .a, .found .a, .hit .a { color: var(--signal); }
.missing .a, .miss .a, .evict .a { color: var(--danger); }
.more { color: var(--ink-3); display: block; }
</style>
