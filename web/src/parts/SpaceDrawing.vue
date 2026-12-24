<script setup lang="ts">
// The free space from the front, with products that go in, next to each other at one scale.
import { computed } from "vue";
import type { Card, Space } from "../engine/types";
import { length } from "../shop/format";

const { space, cards, picked = [] } = defineProps<{ space: Space; cards: Card[]; /** These stand in the space, from the left. Without them the drawing chooses from `cards`. */ picked?: Card[] }>();
const VIEW = { w: 700, h: 460 };
/** These do not stand on the floor. The drawing never chooses them, but the visitor can. */
const HANGS: Record<string, "wall" | "ceiling" | "floor"> = { "wall-art": "wall", mirrors: "wall", clocks: "wall", "wall-lights": "wall", "ceiling-lights": "ceiling", rugs: "floor" };
const PAD = { left: 62, top: 40, right: 24 };

/** The drawing needs a width and a height. An open side gets a likely size. */
const room = computed(() => ({ w: space.w ?? 1600, h: space.h ?? 2100 }));
const scale = computed(() => Math.min((VIEW.w - PAD.left - PAD.right) / room.value.w, (VIEW.h - PAD.top) / room.value.h));
const box = computed(() => {
  const w = room.value.w * scale.value;
  const h = room.value.h * scale.value;
  return { x: PAD.left + (VIEW.w - PAD.left - PAD.right - w) / 2, y: VIEW.h - h, w, h };
});

interface Placed { card: Card; src: string; x: number; y: number; w: number; h: number }
/** One thing with its left side at `x`, in mm from the left of the space and up from its floor. */
function place(card: Card, x: number): Placed & { wide: number } {
  const photo = card.colours[card.colour]!.photo;
  const [left, top, right, bottom] = photo.box ?? [0, 0, 1, 1];
  // The true scale. A photo from the side can look a little larger than the front: it must not leave the space.
  const s = Math.min((photo.mm ?? card.size.w) / photo.w, room.value.h / (photo.h * (bottom - top)), room.value.w / (photo.w * (right - left)));
  const [w, h] = [photo.w * s, photo.h * s];
  const high = h * (bottom - top);
  const hangs = HANGS[card.category];
  const lift = hangs === "ceiling" ? room.value.h - high : hangs === "wall" ? Math.max(0, Math.min(room.value.h - high, 1500 - high / 2)) : 0;
  return { card, src: `${photo.src}${Math.max(w, h) * scale.value > 200 ? "" : "-s"}.avif`, x: x - w * left, y: h * bottom + lift, w, h, wide: w * (right - left) };
}

/** Fills the space from the left with different things until nothing more goes in. */
const chosen = computed(() => {
  const out: Placed[] = [];
  const used = new Set<string>();
  let x = 0;
  const gap = room.value.w * 0.03;
  for (const card of cards) {
    if (used.has(card.category) || !card.colours[card.colour]!.photo.box || HANGS[card.category]) continue;
    const it = place(card, x);
    if (x + it.wide > room.value.w + 1) continue;
    used.add(card.category);
    out.push(it);
    x += it.wide + gap;
    if (out.length === 5) break;
  }
  const step = (room.value.w - (x - gap)) / (out.length + 1);
  return out.map((o, i) => ({ ...o, x: o.x + step * (i + 1) }));
});
/** What the visitor put in, side by side. Each thing takes its own width. */
const put = computed(() => {
  let x = 0;
  return picked.map((card) => {
    const it = place(card, x);
    it.x += Math.max(0, card.size.w - it.wide) / 2;
    x += card.size.w;
    return it;
  });
});
/** The width that is still free, in mm. */
const rest = computed(() => (picked.length && space.w !== null ? space.w - picked.reduce((sum, c) => sum + c.size.w, 0) : 0));
const standing = computed(() => (picked.length ? put.value : chosen.value).map((o) => ({ ...o, x: box.value.x + o.x * scale.value, y: VIEW.h - o.y * scale.value, w: o.w * scale.value, h: o.h * scale.value })));
</script>

<template>
  <svg class="drawing" :viewBox="`0 0 ${VIEW.w} ${VIEW.h}`" preserveAspectRatio="xMidYMax meet" role="img" :aria-label="`A space ${length(room.w)} wide and ${length(room.h)} high${standing.length ? `, with ${standing.map((s) => s.card.name).join(', ')} in it` : ''}`">
    <rect class="room" :x="box.x" :y="box.y" :width="box.w" :height="box.h" />
    <g v-if="rest > 0" class="rest">
      <rect :x="box.x + box.w - rest * scale" :y="box.y" :width="rest * scale" :height="box.h" />
      <text v-if="rest * scale > 24" class="num" :transform="`translate(${box.x + box.w - (rest * scale) / 2 + 6} ${box.y + box.h / 2}) rotate(-90)`" text-anchor="middle">{{ length(rest) }} left</text>
    </g>
    <image v-for="(s, i) in standing" :key="`${s.card.item}${i}`" :href="s.src" :x="s.x" :y="s.y" :width="s.w" :height="s.h" />
    <g class="lines">
      <path :d="`M${box.x} ${box.y - 14}v-10M${box.x + box.w} ${box.y - 14}v-10M${box.x} ${box.y - 19}H${box.x + box.w}M${box.x - 14} ${box.y}h-10M${box.x - 14} ${VIEW.h - 1}h-10M${box.x - 19} ${box.y}V${VIEW.h}`" />
      <text class="num" :x="box.x + box.w / 2" :y="box.y - 26" text-anchor="middle">{{ length(room.w) }}</text>
      <text class="num" :transform="`translate(${box.x - 28} ${box.y + box.h / 2}) rotate(-90)`" text-anchor="middle">{{ length(room.h) }}</text>
    </g>
  </svg>
</template>

<style scoped>
.room { fill: var(--wash); }
.lines path { stroke: currentcolor; stroke-width: 2; fill: none; }
.lines text { fill: currentcolor; font-size: 1.125rem; font-weight: 750; }
.rest rect { fill: var(--rod-5); }
.rest text { fill: var(--ink); font-size: 1.125rem; font-weight: 750; }
</style>
