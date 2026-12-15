<script setup lang="ts">
// The pruned AVL tree as a layered drawing: x is the node's place in key order,
// y is its depth. Touched nodes are blue and fade in in step order.
import { computed, nextTick, onMounted, ref, watch } from "vue";
import type { PrunedNode, PrunedTree } from "../engine/protocol";
import { formatPrice } from "../shop/catalog";

const props = defineProps<{ tree: PrunedTree; inRange: number; range: string }>();

const DX = 50; // space per node in key order
const DY = 46; // space per level
const PAD = 14;
const W = 46; // node width
const H = 20;

interface Placed extends PrunedNode {
  x: number;
  y: number;
}

const layout = computed(() => {
  const byId = new Map(props.tree.nodes.map((n) => [n.id, n]));
  const placed = new Map<number, Placed>();
  let col = 0;
  const walk = (id: number | null) => {
    const n = id === null ? undefined : byId.get(id);
    if (!n) return;
    walk(n.left);
    placed.set(n.id, { ...n, x: PAD + col * DX + W / 2, y: PAD + n.depth * DY + H / 2 });
    col++;
    walk(n.right);
  };
  walk(props.tree.root);
  const nodes = [...placed.values()];
  const edges = nodes.flatMap((n) =>
    [n.left, n.right].flatMap((c) => {
      const child = c === null ? undefined : placed.get(c);
      return child ? [{ key: `${n.id}-${child.id}`, from: n, to: child }] : [];
    }),
  );
  const deepest = nodes.reduce((m, n) => Math.max(m, n.depth), 0);
  return {
    nodes,
    edges,
    width: PAD * 2 + col * DX - (DX - W),
    height: PAD * 2 + deepest * DY + H + 14,
    root: props.tree.root === null ? undefined : placed.get(props.tree.root),
  };
});

const touched = computed(() => layout.value.nodes.filter((n) => n.touch !== null).length);
const delay = (n: PrunedNode) => `${Math.min((n.touch ?? 0) * 12, 1400)}ms`;
const label = computed(
  () => `AVL tree of ${props.tree.total} prices, height ${props.tree.height}. ${touched.value} nodes touched by the range query.`,
);

// Start with the root in view: the panel is narrow and the tree can be wide.
const scroller = ref<HTMLElement | null>(null);
async function centre() {
  await nextTick();
  const el = scroller.value;
  const root = layout.value.root;
  if (el && root) el.scrollLeft = Math.max(0, root.x - el.clientWidth / 2);
}
onMounted(centre);
watch(() => props.tree, centre);
</script>

<template>
  <figure class="tree">
    <div ref="scroller" class="scroll" tabindex="0" role="group" aria-label="Price tree, scrolls sideways">
      <svg :width="layout.width" :height="layout.height" :viewBox="`0 0 ${layout.width} ${layout.height}`" role="img" :aria-label="label">
        <line
          v-for="e in layout.edges"
          :key="e.key"
          class="edge"
          :class="{ on: e.to.touch !== null }"
          :style="{ '--d': delay(e.to) }"
          :x1="e.from.x"
          :y1="e.from.y + H / 2"
          :x2="e.to.x"
          :y2="e.to.y - H / 2"
        />
        <g v-for="n in layout.nodes" :key="n.id" class="node" :class="{ on: n.touch !== null, found: n.found }" :style="{ '--d': delay(n) }">
          <rect :x="n.x - W / 2" :y="n.y - H / 2" :width="W" :height="H" rx="4" />
          <text :x="n.x" :y="n.y + 3.5" text-anchor="middle" class="mono">{{ formatPrice(n.price_cents) }}</text>
          <text v-if="n.hidden" :x="n.x" :y="n.y + H / 2 + 11" text-anchor="middle" class="more mono">+{{ n.hidden }}</text>
        </g>
      </svg>
    </div>
    <figcaption>
      Each box is a book's price. A range query visits only the subtrees that can hold prices in
      range, so it costs about log n steps to find the start, then one visit per book it returns:
      O(log n + k). Blue boxes were touched, in order (solid ones are the answer); grey ones were skipped.
      The shop has <span class="num">{{ tree.total }}</span> prices in a tree
      <span class="num">{{ tree.height }}</span> levels tall; <span class="num">{{ inRange }}</span>
      fall in {{ range }}. Deep nodes the walk never reached are folded into a +count.
    </figcaption>
  </figure>
</template>

<style scoped>
.tree { margin: 0; display: grid; gap: 12px; min-width: 0; }
.scroll { overflow-x: auto; max-width: 100%; border: 1px solid var(--rule); border-radius: var(--r-1); background: var(--card); }
svg { display: block; }
.edge { stroke: var(--rule); stroke-width: 1; }
.edge.on { stroke: var(--signal); animation: ink 220ms both; animation-delay: var(--d); }
.node rect { fill: var(--paper); stroke: var(--ink-3); stroke-width: 1; }
.node text { font-size: 10px; fill: var(--ink-3); }
.node .more { font-size: 9px; }
.node.on { animation: ink 220ms both; animation-delay: var(--d); }
.node.on rect { fill: var(--signal-soft); stroke: var(--signal); stroke-width: 1.5; }
.node.on text { fill: var(--ink); }
.node.found rect { fill: var(--signal); }
.node.found text { fill: var(--card); font-weight: 600; }
figcaption { font-size: 13px; color: var(--ink-2); }
@keyframes ink { from { opacity: 0; } }
</style>
