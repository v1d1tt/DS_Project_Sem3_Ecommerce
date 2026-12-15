<script setup lang="ts">
import { computed } from "vue";
import type { HeapSlot } from "../engine/protocol";

const props = defineProps<{ slots: HeapSlot[]; served: string[]; path: number[]; direction: "up" | "down" }>();

// The tree shows the first four levels; the array row shows more and scrolls.
const TREE_MAX = 15;
const ARRAY_MAX = 40;
const W = 38;
const H = 22;
const DX = 340;
const DY = 40;

const onPath = (i: number) => props.path.includes(i);
const order = (i: number) => props.path.indexOf(i);
const delay = (i: number) => `${Math.min(Math.max(order(i), 0) * 60, 1200)}ms`;

const tree = computed(() => {
  const shown = props.slots.slice(0, TREE_MAX);
  const pos = (i: number) => {
    const level = Math.floor(Math.log2(i + 1));
    const within = i + 1 - 2 ** level;
    return { x: ((within + 0.5) / 2 ** level) * DX, y: H / 2 + 4 + level * DY };
  };
  const nodes = shown.map((s, i) => ({ ...s, i, ...pos(i) }));
  const edges = nodes.slice(1).map((n) => ({ key: n.i, from: pos(Math.floor((n.i - 1) / 2)), to: n, on: onPath(n.i) && onPath(Math.floor((n.i - 1) / 2)) }));
  const levels = nodes.length ? Math.floor(Math.log2(nodes.length)) + 1 : 1;
  return { nodes, edges, height: levels * DY + 12 };
});

const label = computed(() => `Heap of ${props.slots.length} orders. The next order to serve is ${props.slots[0]?.label ?? "none"}.`);
</script>

<template>
  <figure class="heap">
    <p v-if="!slots.length" class="none mono">the heap is empty</p>
    <template v-else>
      <ol class="array mono" aria-label="Heap as an array, slot order">
        <li v-for="(s, i) in slots.slice(0, ARRAY_MAX)" :key="i" :class="{ on: onPath(i), express: s.express }" :style="{ '--d': delay(i) }">
          <span class="ix">{{ i }}</span>
          <span class="v">{{ s.label }}</span>
        </li>
        <li v-if="slots.length > ARRAY_MAX" class="more">+{{ slots.length - ARRAY_MAX }}</li>
      </ol>
      <svg :viewBox="`0 0 ${DX} ${tree.height}`" role="img" :aria-label="label" class="svg">
        <line v-for="e in tree.edges" :key="e.key" class="edge" :class="{ on: e.on }" :x1="e.from.x" :y1="e.from.y + H / 2" :x2="e.to.x" :y2="e.to.y - H / 2" />
        <g v-for="n in tree.nodes" :key="n.i" class="node" :class="{ on: onPath(n.i), express: n.express }" :style="{ '--d': delay(n.i) }">
          <rect :x="n.x - W / 2" :y="n.y - H / 2" :width="W" :height="H" rx="4" />
          <text :x="n.x" :y="n.y + 3.5" text-anchor="middle" class="mono">{{ n.label }}</text>
        </g>
      </svg>
      <p v-if="slots.length > TREE_MAX" class="note mono">The tree shows the top {{ TREE_MAX }} of {{ slots.length }} slots.</p>
    </template>

    <section aria-label="Served stack, newest first" class="served">
      <h3 class="mono">served stack</h3>
      <ol v-if="served.length">
        <li v-for="(s, i) in served.slice(0, 8)" :key="i" :class="{ top: i === 0 }">{{ s }}</li>
        <li v-if="served.length > 8" class="more">+{{ served.length - 8 }} more</li>
      </ol>
      <p v-else class="none mono">empty</p>
    </section>

    <figcaption>
      Slot i has its children at 2i + 1 and 2i + 2, and the next order to serve sits in slot 0. Dark boxes
      are express orders. A new order is placed in the last slot and sifts {{ direction === "up" ? "up" : "down" }} past
      every parent it beats; serving takes slot 0, moves the last order there and sifts it
      {{ direction === "down" ? "down" : "up" }}. Blue boxes are the slots the last step touched. Each costs about
      log n steps, where a sorted list shifts up to n.
    </figcaption>
  </figure>
</template>

<style scoped>
.heap { margin: 0; display: grid; gap: 12px; min-width: 0; }
.array { list-style: none; margin: 0; padding: 0 0 4px; display: flex; gap: 3px; overflow-x: auto; max-width: 100%; }
.array li { flex: none; min-width: 38px; border: 1.5px solid var(--rule); border-radius: var(--r-1); background: var(--card); text-align: center; font-size: 11px; display: grid; }
.array .ix { font-size: 9px; color: var(--ink-3); border-bottom: 1px solid var(--rule); }
.array .v { padding: 2px 3px; }
.array li.express { background: var(--ink); border-color: var(--ink); color: var(--paper); }
.array li.express .ix { color: var(--ink-3); border-color: var(--ink-2); }
.array li.on { border-color: var(--signal); background: var(--signal-soft); color: var(--ink); animation: ink 220ms both; animation-delay: var(--d); }
.array li.more { border: 0; background: none; align-content: center; color: var(--ink-3); }
.svg { width: 100%; height: auto; border: 1px solid var(--rule); border-radius: var(--r-1); background: var(--card); }
.edge { stroke: var(--rule); stroke-width: 1; }
.edge.on { stroke: var(--signal); }
.node rect { fill: var(--paper); stroke: var(--ink-3); stroke-width: 1; }
.node text { font-size: 10px; fill: var(--ink); }
.node.express rect { fill: var(--ink); stroke: var(--ink); }
.node.express text { fill: var(--paper); }
.node.on rect { fill: var(--signal-soft); stroke: var(--signal); stroke-width: 1.5; }
.node.on text { fill: var(--ink); }
.node.on { animation: ink 220ms both; animation-delay: var(--d); }
h3 { font-size: 11px; font-weight: 600; color: var(--ink-3); margin: 0 0 4px; }
.served ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
.served li { border: 1.5px solid var(--rule); border-radius: var(--r-1); padding: 3px 6px; font-size: 12px; background: var(--card); }
.served li.top { border-color: var(--ink); }
.served li.more { border: 0; background: none; color: var(--ink-3); padding: 0 6px; }
.none { margin: 0; font-size: 11px; color: var(--ink-3); border: 1.5px dashed var(--rule); border-radius: var(--r-1); padding: 3px 6px; }
.note { margin: 0; font-size: 11px; color: var(--ink-3); }
figcaption { font-size: 13px; color: var(--ink-2); }
@keyframes ink { from { opacity: 0; transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .array li.on, .node.on { animation: none; } }
</style>
