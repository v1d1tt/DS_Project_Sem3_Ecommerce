<script setup lang="ts">
// All products of the page on shelves at one scale. A small thing is small here, and a lamp for the
// ceiling hangs from the upper edge of its shelf. The home page makes this part in advance, so it has no
// style attribute: sizes are attributes of pictures, and the rest follows from them.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import Yardstick from "./Yardstick.vue";
import Price from "../parts/Price.vue";
import Stars from "../parts/Stars.vue";
import { placed, scaleFor, shelves, type Placed } from "../shop/shelf";
import type { Card } from "../engine/types";
import { length, longest } from "../shop/format";
import { cordOf, hangs } from "../shop/hang";
import { morph } from "../shop/morph";

const { cards, one = false } = defineProps<{ cards: Card[]; /** All products on one shelf. It scrolls sideways when the screen is too narrow for that. */ one?: boolean }>();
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
const full = (i: Placed) => i.high + cord(i);
const gap = computed(() => (narrow.value ? 12 : 28));
const least = computed(() => (narrow.value ? 100 : 136));
const room = computed(() => width.value - STICK);
/** The width of products that stand next to each other, without the gaps. */
const taken = (row: Placed[], scale: number) => row.reduce((sum, i) => sum + Math.max(least.value, i.wide * scale), 0);
const scale = computed(() => {
  let s = scaleFor(items.value.map((i) => ({ ...i, high: full(i) })), room.value * (narrow.value ? 0.86 : 0.46), narrow.value ? 250 : 380);
  const free = room.value - (cards.length - 1) * gap.value;
  if (one && free >= cards.length * least.value) while (taken(items.value, s) > free) s *= 0.99;
  return s;
});
const rows = computed(() => (one ? [items.value] : shelves(items.value, room.value, scale.value, least.value, gap.value)));
const lamps = (row: Placed[]) => row.some((i) => hangs(i.card.category));
/** Height of a shelf. Below a ceiling there is some air, so that no thing touches both the ceiling and the floor. */
const highest = (row: Placed[]) => Math.max(...row.map(full)) * (lamps(row) ? 1.08 : 1);
/** A shelf spreads its products, unless that would leave holes in it. */
const loose = (row: Placed[]) => (room.value - taken(row, scale.value)) / Math.max(1, row.length - 1) > 110;
const to = (c: Card) => ({ path: `/p/${c.slug}`, query: c.colour ? { colour: c.colours[c.colour]!.id } : {} });
const spot = (event: MouseEvent) => morph((event.currentTarget as HTMLElement).querySelector<HTMLElement>(".pic") ?? undefined);
</script>

<template>
  <div ref="box" class="shelves" :class="{ narrow, one, sale: cards.some((c) => c.was) }">
    <div v-for="(row, n) in rows" :key="n" class="shelf" :class="{ ceiling: lamps(row) }">
      <Yardstick :high="highest(row)" :scale="scale" />
      <ul :class="{ loose: loose(row) }">
        <li v-for="i in row" :key="i.card.item" :class="{ hung: hangs(i.card.category) }">
          <RouterLink :to="to(i.card)" @click="spot">
            <span class="pic">
              <svg v-if="cord(i)" class="cord" width="2" :height="cord(i) * scale" aria-hidden="true"><rect width="2" height="100%" /></svg>
              <img :src="`${i.photo.src}${Math.max(i.wide, i.high) * scale > 230 ? '' : '-s'}.avif`" :width="Math.max(2, i.wide * scale)" :height="Math.max(2, i.high * scale)" alt="" loading="lazy" decoding="async" />
            </span>
            <span class="label" :class="`rod-${i.card.size_class}`">
              <span class="name">{{ i.card.name }}</span>
              <b class="num">{{ length(longest(i.card.size)) }}</b>
              <Price class="cost" :price="i.card.price" :was="i.card.was" :from="i.card.price_from" />
              <Stars v-if="i.card.reviews" :rating="i.card.rating" :count="i.card.reviews" :size="13" />
            </span>
          </RouterLink>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.shelves { --label: 7rem; display: grid; gap: 2rem; }
.shelves.narrow { --label: 8.25rem; }
/* A lower price takes one line more. */
.shelves.sale { --label: 8rem; }
.shelves.narrow.sale { --label: 9.5rem; }
.shelf { position: relative; display: flex; align-items: flex-end; gap: 8px; min-width: 0; }
.shelf > .stick { margin-bottom: var(--label); }
/* The floor, and the ceiling when a lamp hangs there. */
.shelf::before, .ceiling::after { content: ""; position: absolute; left: 3.25rem; right: 0; height: 2px; background: var(--ink); }
.shelf::before { bottom: calc(var(--label) - 2px); }
.ceiling::after { top: -2px; }
/* The stick beside it has the height of the shelf. */
ul { align-self: stretch; flex: 1; min-width: 0; display: flex; align-items: flex-end; justify-content: space-between; gap: 0; }
.loose { justify-content: flex-start; gap: 4rem; }
/* A product is as wide as its picture. Its label takes that width and has a least one. */
li { flex: none; min-width: 8.5rem; }
.narrow li { min-width: 6.25rem; }
a { display: grid; justify-items: center; text-decoration: none; }
.pic { display: flex; justify-content: center; align-items: flex-end; }
.pic img { flex: none; max-width: none; transition: transform var(--move) var(--out); transform-origin: 50% 100%; }
a:hover img { transform: translateY(-6px); }
.hung { align-self: stretch; }
.hung a { height: 100%; grid-template-rows: 1fr auto; }
.hung .pic { flex-direction: column; justify-content: flex-start; align-items: center; transform-origin: 50% 0; transition: transform var(--move) var(--out); }
.hung a:hover .pic { transform: rotate(2deg); }
.hung a:hover img { transform: none; }
.cord { display: block; flex: none; fill: var(--ink); }
.label { position: relative; display: grid; align-content: start; gap: 0.125rem; grid-auto-rows: max-content; width: 0; min-width: 100%; height: var(--label); padding-top: 0.75rem; font-size: var(--t-2); line-height: 1.25; }
.label::after { content: ""; position: absolute; left: 0; top: 0; width: 100%; height: 6px; background: var(--rod); border-radius: 0 0 1.5px 1.5px; }
.rod-1::after { box-shadow: inset 0 0 0 1px var(--deep); }
.name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; font-weight: 650; }
a:hover .name { text-decoration: underline; }
.label .cost { font-size: var(--t-3); }

/* One shelf goes on to the edge of the screen, so that a cut product shows that there is more. */
.one ul { overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; gap: 0.75rem; margin: -0.5rem calc(var(--side) * -1) 0 -4px; padding: 0.5rem var(--side) 0 4px; }
.one.narrow .shelf::before { right: calc(var(--side) * -1); }
.one li { scroll-snap-align: start; scroll-margin-left: 4px; }
</style>
