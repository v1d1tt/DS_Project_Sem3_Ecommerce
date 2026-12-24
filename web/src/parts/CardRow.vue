<script setup lang="ts">
// A row of products that scrolls sideways, with buttons for people who do not scroll.
import { onMounted, onUnmounted, ref } from "vue";
import Icon from "./Icon.vue";
import ProductCard from "./ProductCard.vue";
import type { Card } from "../engine/types";

defineProps<{ title: string; cards: Card[]; to?: string; more?: string }>();
const row = ref<HTMLElement>();
const start = ref(true);
const end = ref(false);
function look() {
  const r = row.value;
  if (!r) return;
  start.value = r.scrollLeft < 8;
  end.value = r.scrollLeft + r.clientWidth > r.scrollWidth - 8;
}
const move = (way: number) => row.value?.scrollBy({ left: way * row.value.clientWidth * 0.85, behavior: "smooth" });
let watcher: ResizeObserver | undefined;
onMounted(() => { watcher = new ResizeObserver(look); watcher.observe(row.value!); });
onUnmounted(() => watcher?.disconnect());
</script>

<template>
  <section class="row" :aria-label="title">
    <div class="head">
      <h2>{{ title }}</h2>
      <RouterLink v-if="to" :to="to" class="link">{{ more ?? "See all" }}</RouterLink>
      <div class="moves" :class="{ none: start && end }">
        <button type="button" :aria-label="`${title}: back`" :disabled="start" @click="move(-1)"><Icon name="left" /></button>
        <button type="button" :aria-label="`${title}: forward`" :disabled="end" @click="move(1)"><Icon name="right" /></button>
      </div>
    </div>
    <ul ref="row" tabindex="-1" @scroll.passive="look">
      <li v-for="c in cards" :key="c.item"><ProductCard :card="c" sizes="(max-width: 40rem) 44vw, 17rem" /></li>
    </ul>
  </section>
</template>

<style scoped>
.head { display: flex; align-items: baseline; gap: 0.5rem 1.25rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.moves { margin-left: auto; display: flex; gap: 0.5rem; align-self: end; }
.moves.none { visibility: hidden; }
.moves button { width: 2.75rem; height: 2.75rem; display: grid; place-items: center; border: 2px solid var(--ink); border-radius: var(--r); transition: background var(--quick), color var(--quick); }
.moves button:hover:not(:disabled) { background: var(--ink); color: #fff; }
.moves button:disabled { border-color: var(--line); color: var(--line-2); }
ul { display: grid; grid-auto-flow: column; grid-auto-columns: clamp(10.25rem, 44vw, 16.5rem); gap: 1.25rem; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none; margin: -0.5rem calc(var(--side) * -1); padding: 0.5rem var(--side); scroll-padding-inline: var(--side); }
li { scroll-snap-align: start; min-width: 0; }
@media (max-width: 52rem) { .moves { display: none; } ul { gap: 0.75rem; } }
</style>
