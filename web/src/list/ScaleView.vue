<script setup lang="ts">
// All products of the page on shelves at one scale. A small thing is small here, and a lamp for the
// ceiling hangs from the upper edge of its shelf.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import Yardstick from "./Yardstick.vue";
import { placed, scaleFor, shelves, type Placed } from "../shop/shelf";
import type { Card } from "../engine/types";
import { length, money, longest } from "../shop/format";
import { cordOf, hangs } from "../shop/hang";
import { morph } from "../shop/morph";

const { cards } = defineProps<{ cards: Card[] }>();
const box = ref<HTMLElement>();
const width = ref(1000);
let watcher: ResizeObserver | undefined;
/** A list that is still hidden has no width. It keeps the one it has. */
const take = (w: number) => { if (w) width.value = w; };
onMounted(() => {
  take(box.value!.clientWidth);
  // The height of the shelves follows from the width, so a new width waits for the next frame.
  watcher = new ResizeObserver(([e]) => requestAnimationFrame(() => take(e!.contentRect.width)));
  watcher.observe(box.value!);
});
onBeforeUnmount(() => watcher?.disconnect());

const STICK = 76;
const items = computed(() => cards.map(placed));
const narrow = computed(() => width.value < 620);
const cord = (i: Placed) => cordOf(i.card.category, i.card.size, i.high);
const scale = computed(() => scaleFor(items.value.map((i) => ({ ...i, high: i.high + cord(i) })), (width.value - STICK) * (narrow.value ? 0.86 : 0.46), narrow.value ? 250 : 380));
const gap = computed(() => (narrow.value ? 12 : 28));
const least = computed(() => (narrow.value ? 100 : 136));
const cell = (i: Placed) => Math.max(least.value, i.wide * scale.value);
const rows = computed(() => shelves(items.value, width.value - STICK, scale.value, least.value, gap.value));
const lamps = (row: Placed[]) => row.some((i) => hangs(i.card.category));
/** Height of a shelf. Below a ceiling there is some air, so that no thing touches both the ceiling and the floor. */
const highest = (row: Placed[]) => Math.max(...row.map((i) => i.high + cord(i))) * (lamps(row) ? 1.08 : 1);
/** A shelf spreads its products, unless that would leave holes in it. */
function between(row: Placed[]): number {
  const spare = (width.value - STICK - row.reduce((sum, i) => sum + cell(i), 0)) / Math.max(1, row.length - 1);
  return spare > 110 ? 64 : Math.floor(spare);
}
const to = (c: Card) => ({ path: `/p/${c.slug}`, query: c.colour ? { colour: c.colours[c.colour]!.id } : {} });
const spot = (event: MouseEvent) => morph((event.currentTarget as HTMLElement).querySelector<HTMLElement>(".pic") ?? undefined);
</script>

<template>
  <div ref="box" class="shelves">
    <div v-for="(row, n) in rows" :key="n" class="shelf">
      <Yardstick :high="highest(row)" :scale="scale" />
      <ul :class="{ ceiling: lamps(row) }" :style="{ gap: `${between(row)}px` }">
        <li v-for="i in row" :key="i.card.item" :style="{ width: `${cell(i)}px` }">
          <RouterLink :to="to(i.card)" @click="spot">
            <span class="pic" :class="{ hung: hangs(i.card.category) }" :style="hangs(i.card.category) ? { height: `${highest(row) * scale}px` } : undefined">
              <span v-if="cord(i)" class="cord" :style="{ height: `${cord(i) * scale}px` }" />
              <img :src="`${i.photo.src}${Math.max(i.wide, i.high) * scale > 230 ? '' : '-s'}.avif`" :width="Math.max(2, i.wide * scale)" :height="Math.max(2, i.high * scale)" alt="" loading="lazy" decoding="async" />
            </span>
            <span class="label" :class="`rod-${i.card.size_class}`"><span class="name">{{ i.card.name }}</span><span class="num"><b>{{ length(longest(i.card.size)) }}</b> {{ money(i.card.price) }}</span></span>
          </RouterLink>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.shelves { display: grid; gap: 2.25rem; }
.shelf { display: flex; align-items: flex-end; gap: 8px; }
.shelf > .stick { margin-bottom: 5.5rem; }
ul { position: relative; flex: 1; min-width: 0; display: flex; align-items: flex-end; }
ul::before { content: ""; position: absolute; left: -1.5rem; right: 0; bottom: 5.375rem; height: 2px; background: var(--ink); }
.ceiling::after { content: ""; position: absolute; left: -1.5rem; right: 0; top: -2px; height: 2px; background: var(--ink); }
li { flex: none; min-width: 0; }
a { display: grid; justify-items: center; text-decoration: none; }
.pic { display: flex; justify-content: center; align-items: flex-end; width: 100%; }
.pic img { flex: none; max-width: none; transition: transform var(--move) var(--out); transform-origin: 50% 100%; }
a:hover img { transform: translateY(-6px); }
.hung { flex-direction: column; justify-content: flex-start; align-items: center; transform-origin: 50% 0; transition: transform var(--move) var(--out); }
.cord { flex: none; width: 2px; background: var(--ink); }
a:hover .hung { transform: rotate(2deg); }
a:hover .hung img { transform: none; }
.label { position: relative; display: grid; align-content: start; gap: 0.125rem; width: 100%; height: 5.5rem; padding-top: 0.75rem; font-size: var(--t-2); line-height: 1.25; }
.label::after { content: ""; position: absolute; left: 0; top: 0; width: 100%; height: 6px; background: var(--rod); border-radius: 0 0 1.5px 1.5px; }
.rod-1::after { box-shadow: inset 0 0 0 1px var(--deep); }
.name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; font-weight: 650; }
a:hover .name { text-decoration: underline; }
b { margin-right: 0.375rem; }
</style>
