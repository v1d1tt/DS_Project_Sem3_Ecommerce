<script setup lang="ts">
import { computed } from "vue";
import FacetList from "./FacetList.vue";
import FacetRange from "./FacetRange.vue";
import Icon from "../parts/Icon.vue";
import SpaceFields from "../parts/SpaceFields.vue";
import { flip, limit, spaceText, type Edit } from "./chips";
import type { Facet, Query, Reading, Space } from "../engine/types";
import { hasSpace, space } from "../shop/prefs";

const { query, facets, fixed, readings } = defineProps<{ query: Query; facets: Facet[]; fixed: Set<string>; /** Limits in the words of the search. */ readings: Reading[] }>();
const emit = defineEmits<{ edit: [edit: Edit] }>();

const flags = computed(() => facets.filter((f) => f.kind === "flag" && !fixed.has(f.id)));
const groups = computed(() => facets.filter((f) => f.kind !== "flag" && !fixed.has(f.id)));
/** The first groups are open, and every group that has or had a choice in it: it must not close while the shopper is in it. */
const used = new Set<string>();
function open(f: Facet, i: number): boolean {
  if (i < 4 || f.values.some((v) => v.on) || (f.range && (f.range.from !== null || f.range.to !== null))) used.add(f.id);
  return used.has(f.id);
}

const free = computed<Space>(() => query.filters.fits ?? { w: null, d: null, h: null });
function fits(next: Space) {
  const some = next.w !== null || next.d !== null || next.h !== null;
  if (some) space.value = { ...next };
  emit("edit", (q) => { q.filters.fits = some ? next : null; });
}
</script>

<template>
  <div class="filters">
    <ul v-if="flags.length" class="flags">
      <li v-for="f in flags" :key="f.id"><button type="button" :aria-pressed="f.values[0]!.on" @click="emit('edit', flip(f, f.values[0]!.id, readings))">{{ f.name }} <span class="num">{{ f.values[0]!.count }}</span></button></li>
    </ul>

    <details open>
      <summary>Will it fit?<Icon name="down" :size="18" /></summary>
      <div class="body">
        <SpaceFields :model-value="free" @update:model-value="fits" />
        <button v-if="!query.filters.fits && hasSpace()" type="button" class="link small" @click="fits({ ...space })">Use my space, {{ spaceText(space) }}</button>
        <p v-else class="hint">The size of your free space. We turn things sideways when that helps.</p>
      </div>
    </details>

    <details v-for="(f, i) in groups" :key="f.id" :open="open(f, i)">
      <summary>{{ f.name }}<Icon name="down" :size="18" /></summary>
      <div class="body">
        <FacetRange v-if="f.kind === 'range'" :facet="f" @pick="(from, to) => emit('edit', limit(f, from, to, readings))" />
        <FacetList v-else :facet="f" @flip="(id) => emit('edit', flip(f, id, readings))" />
      </div>
    </details>
  </div>
</template>

<style scoped>
.flags { display: flex; flex-wrap: wrap; gap: 0.5rem; padding-bottom: 1rem; }
.flags button { min-height: 2.25rem; padding: 0.25rem 0.75rem; border: 2px solid var(--line-2); border-radius: var(--r); font-weight: 650; font-size: var(--t-2); transition: background var(--quick), color var(--quick); }
.flags button:hover { border-color: var(--ink); }
.flags .num { color: var(--soft); font-weight: 400; margin-left: 0.125rem; }
.flags [aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: #fff; }
.flags [aria-pressed="true"] .num { color: inherit; }
details { border-top: 1px solid var(--line); }
summary { display: flex; align-items: center; justify-content: space-between; min-height: 3rem; font-weight: 700; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary .icon { transition: transform var(--quick); }
[open] > summary .icon { transform: rotate(180deg); }
.body { display: grid; gap: 0.5rem; padding-bottom: 1.25rem; justify-items: stretch; }
.body > .link { justify-self: start; text-align: left; }
.filters :deep(.space) { gap: 0.5rem; }
.filters :deep(.space .input) { min-height: var(--tap); padding: 0.25rem 1.75rem 0.25rem 0.5rem; font-size: var(--t-3); }
.filters :deep(.space .unit) { right: 0.5rem; }
</style>
