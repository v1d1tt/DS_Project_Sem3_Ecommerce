<script setup lang="ts">
// The product next to something everybody knows, at one scale. A lamp for the ceiling hangs from one.
import { computed, ref } from "vue";
import Rod from "./Rod.vue";
import { THINGS } from "./things";
import { useBox } from "./useBox";
import type { Photo, Size } from "../engine/types";
import type { ProductPage } from "../router";
import { length, longest } from "../shop/format";
import { cordOf, hangs } from "../shop/hang";
import { usePage } from "../shop/page";
import { bodyHeight, units } from "../shop/prefs";

const { photo, size, name, category = usePage<ProductPage>().value.card.category } = defineProps<{ photo: Photo; size: Size; name: string; category?: string }>();
/** Height of the ceiling in mm. */
const CEILING = 2400;
const frame = ref<HTMLElement>();
const box = useBox(frame);
/** Under a ceiling a coin or a bottle would be a dot. */
const things = computed(() => (hangs(category) ? THINGS.filter((t) => t.h > 1000) : THINGS));
const id = ref(things.value.find((t) => longest(size) <= t.upTo)!.id);
const thing = computed(() => {
  const t = THINGS.find((x) => x.id === id.value)!;
  const s = t.id === "person" ? bodyHeight.value / t.h : 1;
  return { ...t, s, w: t.w * s, h: t.h * s };
});

const drawn = computed(() => {
  if (!box.w || !photo.mm) return null;
  const [l, t, r, b] = photo.box ?? [0, 0, 1, 1];
  const high = (photo.mm * photo.h) / photo.w;
  const hung = hangs(category);
  // The box of a lamp can leave out the rod above it, so a lamp counts from the upper edge of the photo.
  const cord = cordOf(category, size, high * b);
  const own = { w: photo.mm * (r - l), h: hung ? CEILING : high * (b - t) };
  const room = { w: box.w - 150, h: box.h - 34 };
  const all = thing.value.w + own.w;
  const px = Math.min((room.w * 0.86) / all, room.h / Math.max(thing.value.h, own.h));
  const gap = Math.min(110, room.w - all * px);
  const start = 75 + (room.w - all * px - gap) / 2;
  const floor = box.h - 34;
  const at = start + thing.value.w * px + gap;
  const ceiling = floor - CEILING * px;
  return {
    px, floor, thing: start, image: { x: at - l * photo.mm * px, y: hung ? ceiling + cord * px : floor - b * high * px, w: photo.mm * px, h: high * px },
    hung: hung ? { ceiling, x: at + (own.w * px) / 2, cord: cord * px } : null,
  };
});
const height = (event: Event) => { bodyHeight.value = Number((event.target as HTMLInputElement).value); };
</script>

<template>
  <div class="next">
    <div ref="frame" class="frame">
      <svg v-if="drawn" role="img" :aria-label="`${name} next to: ${thing.name}, ${length(thing.h)} high`">
        <g :transform="`translate(${drawn.thing} ${drawn.floor}) scale(${drawn.px * thing.s})`" class="thing"><path class="body" :d="thing.body" /><path class="lines" :d="thing.lines" /></g>
        <image :href="`${photo.src}.avif`" :x="drawn.image.x" :y="drawn.image.y" :width="drawn.image.w" :height="drawn.image.h" />
        <template v-if="drawn.hung">
          <path v-if="drawn.hung.cord" class="floor" :d="`M${drawn.hung.x} ${drawn.hung.ceiling}v${drawn.hung.cord}`" />
          <path class="floor" :d="`M0 ${drawn.hung.ceiling - 1}H${box.w}`" />
          <text :x="box.w" :y="drawn.hung.ceiling - 10" text-anchor="end">Ceiling at {{ length(CEILING) }}</text>
        </template>
        <path class="floor" :d="`M0 ${drawn.floor + 1}H${box.w}`" />
        <Rod :key="id" up :x="drawn.thing - 26" :y="drawn.floor" :mm="thing.h" :px="drawn.px" :label="length(thing.h)" />
        <text :x="drawn.thing + (thing.w * drawn.px) / 2" :y="drawn.floor + 24" text-anchor="middle">{{ thing.name }}</text>
      </svg>
    </div>
    <div class="tools">
      <div class="things" role="group" aria-label="Next to">
        <button v-for="t in things" :key="t.id" type="button" :aria-pressed="t.id === id" @click="id = t.id">{{ t.name }}</button>
      </div>
      <label v-if="id === 'person'" class="height"><span>Your height</span><input type="range" :min="units === 'cm' ? 1000 : 990.6" :max="units === 'cm' ? 2100 : 2108.2" :step="units === 'cm' ? 10 : 25.4" :value="bodyHeight" @input="height" /><output class="num">{{ length(bodyHeight) }}</output></label>
    </div>
  </div>
</template>

<style scoped>
.next { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; padding: 4.25rem 1rem 1rem; }
.frame { min-height: 0; }
svg { width: 100%; height: 100%; overflow: visible; }
.body { fill: #fff; stroke: var(--ink); stroke-width: 2; vector-effect: non-scaling-stroke; }
.lines { fill: none; stroke: var(--line-2); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.floor { stroke: var(--ink); stroke-width: 2; }
text { font-weight: 700; font-size: 0.9375rem; fill: var(--ink); }
.tools { display: grid; justify-items: center; gap: 0.5rem; padding-top: 0.5rem; }
.things { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.25rem; }
.things button { min-height: var(--tap); padding: 0 0.625rem; font-weight: 650; font-size: var(--t-2); border-radius: var(--r); border: 2px solid transparent; }
.things button:hover { border-color: var(--ink); }
.things [aria-pressed="true"] { background: var(--ink); color: #fff; }
.height { display: flex; align-items: center; gap: 0.75rem; font-weight: 650; font-size: var(--t-2); }
.height input { width: 11rem; }
output { min-width: 4rem; }
</style>
