<script setup lang="ts">
import { computed } from "vue";
import HeapDiagram from "./HeapDiagram.vue";
import NeighbourhoodDiagram from "./NeighbourhoodDiagram.vue";
import LruDiagram from "./LruDiagram.vue";
import StackDiagram from "./StackDiagram.vue";
import StepLog from "./StepLog.vue";
import TreeDiagram from "./TreeDiagram.vue";
import TrieDiagram from "./TrieDiagram.vue";
import { lastRun, stepsOf } from "./xray";

const run = lastRun;
const ratio = computed(() => {
  const r = run.value;
  if (!r?.naiveSteps || stepsOf(r) === 0) return null;
  const x = r.naiveSteps / stepsOf(r);
  return x > 1 ? x : null; // the bars still show the truth when the naive way was shorter
});
const bar = (n: number, max: number) => `${Math.max(2, (n / max) * 100)}%`;
</script>

<template>
  <section class="xray" aria-labelledby="xray-title" aria-live="polite">
    <header class="head">
      <h2 id="xray-title" class="mono">X-ray</h2>
      <span v-if="run" class="tag mono">{{ run.trace.structure }} · {{ run.trace.operation }}</span>
    </header>

    <p v-if="!run" class="empty">
      Use the shop and this panel shows the data structure that answered: which
      nodes it touched, in what order, and how much work it saved.
    </p>

    <template v-else>
      <p class="what">{{ run.title }}</p>
      <dl class="readout mono">
        <div><dt>steps</dt><dd class="num">{{ stepsOf(run) }}</dd></div>
        <div><dt>worker time</dt><dd class="num">{{ run.ms < 0.1 ? "<0.1" : run.ms.toFixed(1) }} ms</dd></div>
        <div v-if="run.also"><dt>{{ run.also.label }} steps</dt><dd class="num">{{ run.also.trace.steps.length }}</dd></div>
        <div v-if="ratio"><dt>fewer than {{ run.naiveLabel ?? "naive" }}</dt><dd class="num">{{ ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1) }}×</dd></div>
      </dl>

      <div v-if="run.naiveSteps" class="bars" role="img" :aria-label="`${stepsOf(run)} steps against ${run.naiveSteps} for the naive version`">
        <div class="bar"><span class="mono">{{ run.trace.structure }}</span><i :style="{ width: bar(stepsOf(run), Math.max(run.naiveSteps, stepsOf(run))) }" class="ours" /></div>
        <div class="bar"><span class="mono">{{ run.naiveLabel ?? "naive" }}</span><i :style="{ width: bar(run.naiveSteps, Math.max(run.naiveSteps, stepsOf(run))) }" /></div>
      </div>

      <LruDiagram v-if="run.diagram.kind === 'lru'" v-bind="run.diagram" />
      <StackDiagram v-else-if="run.diagram.kind === 'stacks'" v-bind="run.diagram" />
      <HeapDiagram v-else-if="run.diagram.kind === 'heap'" v-bind="run.diagram" />
      <NeighbourhoodDiagram v-else-if="run.diagram.kind === 'neighbourhood'" v-bind="run.diagram" />
      <TrieDiagram v-if="run.diagram.kind === 'trie'" v-bind="run.diagram" />
      <TreeDiagram v-else-if="run.diagram.kind === 'tree'" v-bind="run.diagram" />

      <details v-if="run.trace.steps.length" class="steps">
        <summary>Every step{{ run.also ? ` of the ${run.trace.structure}` : "" }}</summary>
        <StepLog :steps="run.trace.steps" />
      </details>
      <details v-if="run.also" class="steps">
        <summary>Every step of the {{ run.also.label }}</summary>
        <StepLog :steps="run.also.trace.steps" />
      </details>
    </template>
  </section>
</template>

<style scoped>
.xray {
  border: 1px solid var(--ink); border-radius: var(--r-2); background: var(--card);
  padding: 16px; display: grid; gap: 14px; align-content: start;
  background-image: linear-gradient(var(--paper-2) 1px, transparent 1px), linear-gradient(90deg, var(--paper-2) 1px, transparent 1px);
  background-size: 16px 16px;
}
.head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; border-bottom: 1px solid var(--ink); padding-bottom: 8px; }
h2 { font-size: 14px; font-weight: 700; letter-spacing: 0.02em; }
.tag { font-size: 12px; color: var(--signal); }
.empty, .what { margin: 0; font-size: 14px; color: var(--ink-2); }
.what { color: var(--ink); }
.readout { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 8px; margin: 0; }
.readout div { background: var(--card); border: 1px solid var(--rule); border-radius: var(--r-1); padding: 6px 8px; }
dt { font-size: 11px; color: var(--ink-3); white-space: nowrap; }
dd { margin: 0; font-size: 15px; font-weight: 600; }
.bars { display: grid; gap: 6px; }
.bar { display: grid; grid-template-columns: 7ch 1fr; align-items: center; gap: 8px; font-size: 11px; }
.bar i { display: block; height: 8px; background: var(--ink-3); border-radius: 1px; transition: width 300ms cubic-bezier(0.2, 0.7, 0.2, 1); }
.bar i.ours { background: var(--signal); }
.steps summary { cursor: pointer; font-size: 13px; color: var(--ink-2); }
.steps[open] summary { margin-bottom: 8px; }
</style>
