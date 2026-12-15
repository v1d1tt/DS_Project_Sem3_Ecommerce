<script setup lang="ts">
import type { PathNode } from "../engine/protocol";

defineProps<{ path: PathNode[]; terms: string[]; completion: string | null; nodes: number; words: number }>();
</script>

<template>
  <figure class="trie">
    <ol class="chain" aria-label="Path through the trie">
      <li v-for="(n, i) in path" :key="n.node" :style="{ '--i': i }">
        <span class="box mono" :class="{ root: n.ch === null }">{{ n.ch ?? "·" }}</span>
        <span class="kids mono num">{{ n.children }}</span>
      </li>
      <li v-if="completion" class="ghost" :style="{ '--i': path.length }">
        <span class="box mono">{{ completion.slice(path.length - 1) }}</span>
        <span class="kids mono">best</span>
      </li>
    </ol>
    <figcaption>
      Each box is a node; the number under it is how many children it has. The
      walk costs one step per letter, whatever the shop size. The trie holds
      <span class="num">{{ words }}</span> words in <span class="num">{{ nodes }}</span> nodes.
    </figcaption>
  </figure>
</template>

<style scoped>
.chain { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 0; margin: 0; padding: 0; }
li { display: grid; justify-items: center; gap: 2px; position: relative; padding-right: 14px; animation: ink 220ms both; animation-delay: calc(var(--i) * 45ms); }
li:not(:last-child)::after { content: ""; position: absolute; right: 2px; top: 14px; width: 10px; border-top: 1.5px solid var(--ink); }
.box { min-width: 28px; height: 28px; padding: 0 6px; display: grid; place-items: center; border: 1.5px solid var(--signal); background: var(--signal-soft); color: var(--ink); font-weight: 600; border-radius: var(--r-1); }
.box.root { border-color: var(--ink); background: var(--card); }
.ghost .box { border-style: dashed; border-color: var(--ink-3); background: transparent; color: var(--ink-2); font-weight: 400; }
.kids { font-size: 11px; color: var(--ink-3); }
figcaption { margin-top: 12px; font-size: 13px; color: var(--ink-2); }
@keyframes ink { from { opacity: 0; transform: translateY(4px); } }
</style>
