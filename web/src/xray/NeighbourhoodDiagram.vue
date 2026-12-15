<script setup lang="ts">
import { computed } from "vue";
import { ring, shortTitle } from "../shop/recs";
import type { Neighbour } from "./xray";

const props = defineProps<{ centre: string; nodes: Neighbour[]; neighbours: number; orders: number }>();

const W = 340;
const H = 300;
const CX = W / 2;
const CY = H / 2;

const placed = computed(() =>
  ring(props.nodes.length, CX, CY, 118, 98).map((p, i) => {
    const n = props.nodes[i]!;
    // The weight sits part of the way along the edge, so it never covers a title.
    return { ...n, ...p, wx: CX + (p.x - CX) * 0.55, wy: CY + (p.y - CY) * 0.55 };
  }),
);
const label = computed(
  () => `${shortTitle(props.centre, 40)} is joined to ${props.neighbours} ${props.neighbours === 1 ? "book" : "books"} by orders. The picture shows ${props.nodes.length}.`,
);
</script>

<template>
  <figure class="hood">
    <p v-if="!nodes.length" class="none mono">no order has this book with another book yet</p>
    <svg v-else :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="label" class="svg">
      <line v-for="n in placed" :key="'e' + n.book" class="edge" :class="{ on: n.chosen }" :x1="CX" :y1="CY" :x2="n.x" :y2="n.y" />
      <g v-for="n in placed" :key="'w' + n.book" class="weight mono">
        <rect :x="n.wx - 9" :y="n.wy - 7" width="18" height="14" rx="3" />
        <text :x="n.wx" :y="n.wy + 3.5" text-anchor="middle">{{ n.weight }}</text>
      </g>
      <g v-for="n in placed" :key="'n' + n.book" class="node" :class="{ on: n.chosen }">
        <title>{{ n.title }}, bought together {{ n.weight }}</title>
        <circle :cx="n.x" :cy="n.y" r="5" />
        <text :x="n.x" :y="n.y + (n.y < CY ? -10 : 17)" text-anchor="middle" class="mono">{{ shortTitle(n.title, 16) }}</text>
      </g>
      <g class="centre">
        <circle :cx="CX" :cy="CY" r="9" />
        <text :x="CX" :y="CY + 24" text-anchor="middle" class="mono">{{ shortTitle(centre, 20) }}</text>
      </g>
    </svg>
    <p class="note mono">{{ neighbours }} {{ neighbours === 1 ? "neighbour" : "neighbours" }} · {{ orders }} {{ orders === 1 ? "order" : "orders" }}</p>
    <figcaption>
      Each book is a node and each pair that shared an order is an edge; the number on the edge counts
      the orders they shared. Looking up one book reads only its own list of neighbours. Blue books are the ones
      the page shows; the others are next in line. Counting pairs the naive way means looking through every order.
    </figcaption>
  </figure>
</template>

<style scoped>
.hood { margin: 0; display: grid; gap: 10px; min-width: 0; }
.svg { width: 100%; height: auto; border: 1px solid var(--rule); border-radius: var(--r-1); background: var(--card); }
.edge { stroke: var(--rule); stroke-width: 1; }
.edge.on { stroke: var(--signal); stroke-width: 1.5; }
.weight rect { fill: var(--card); stroke: var(--rule); stroke-width: 1; }
.weight text { font-size: 9px; fill: var(--ink-2); }
.node circle { fill: var(--paper); stroke: var(--ink-3); stroke-width: 1.5; }
.node text { font-size: 9px; fill: var(--ink-2); }
.node.on circle { fill: var(--signal-soft); stroke: var(--signal); animation: ink 220ms both; }
.node.on text { fill: var(--ink); }
.centre circle { fill: var(--ink); }
.centre text { font-size: 10px; font-weight: 700; fill: var(--ink); }
.none { margin: 0; font-size: 11px; color: var(--ink-3); border: 1.5px dashed var(--rule); border-radius: var(--r-1); padding: 3px 6px; }
.note { margin: 0; font-size: 11px; color: var(--ink-3); }
figcaption { font-size: 13px; color: var(--ink-2); }
@keyframes ink { from { opacity: 0; transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .node.on circle { animation: none; } }
</style>
