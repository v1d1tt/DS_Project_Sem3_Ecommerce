<script setup lang="ts">
import { computed } from "vue";
import type { LruSlot } from "../engine/protocol";

const props = defineProps<{ slots: LruSlot[]; capacity: number; touched: number | null; evicted: LruSlot | null }>();
const empty = computed(() => Math.max(0, props.capacity - props.slots.length));
</script>

<template>
  <figure class="lru">
    <div class="ends mono"><span>newest</span><span>oldest</span></div>
    <ol class="row" aria-label="Recently viewed, newest first">
      <li v-for="s in slots" :key="s.book" class="slot" :class="{ hot: s.book === touched }">
        <span class="t">{{ s.label }}</span>
      </li>
      <li v-for="i in empty" :key="'e' + i" class="slot free" aria-hidden="true" />
      <li v-if="evicted" class="slot out">
        <span class="t">{{ evicted.label }}</span>
        <span class="tag mono">evicted</span>
      </li>
    </ol>
    <figcaption>
      A hash map finds a book in one step; a linked list keeps the order. A book
      you view again jumps to the front. When all {{ capacity }} slots are full, the
      oldest one is pushed out.
    </figcaption>
  </figure>
</template>

<style scoped>
.lru { margin: 0; }
.ends { display: flex; justify-content: space-between; font-size: 11px; color: var(--ink-3); margin-bottom: 4px; }
.row { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.slot { position: relative; width: 44px; height: 62px; padding: 4px; border: 1.5px solid var(--ink); border-radius: var(--r-1); background: var(--card); overflow: hidden; animation: ink 220ms both; }
.t { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; font: 600 9.5px/1.15 var(--serif); overflow-wrap: anywhere; }
.hot { border-color: var(--signal); background: var(--signal-soft); }
.free { border: 1.5px dashed var(--rule); background: transparent; animation: none; }
.out { border-style: dashed; border-color: var(--danger); background: transparent; color: var(--ink-3); }
.out .t { text-decoration: line-through; }
.tag { position: absolute; left: 0; right: 0; bottom: 0; font-size: 9px; text-align: center; background: var(--card); color: var(--danger); }
figcaption { margin-top: 12px; font-size: 13px; color: var(--ink-2); }
@keyframes ink { from { opacity: 0; transform: translateY(4px); } }
</style>
