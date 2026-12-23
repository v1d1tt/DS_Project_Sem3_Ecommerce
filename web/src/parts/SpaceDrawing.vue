<script setup lang="ts">
// The free space from the front, with products that go in, next to each other at one scale.
import { computed } from "vue";
import type { Card, Space } from "../engine/types";
import { length } from "../shop/format";

const { space, cards } = defineProps<{ space: Space; cards: Card[] }>();
const VIEW = { w: 700, h: 460 };
/** These hang on a wall or lie on the floor, so they do not stand in the drawing. */
const HANGS = new Set(["rugs", "wall-art", "mirrors", "clocks", "ceiling-lights", "wall-lights"]);
const PAD = { left: 62, top: 40, right: 24 };

/** The drawing needs a width and a height. An open side gets a likely size. */
const room = computed(() => ({ w: space.w ?? 1600, h: space.h ?? 2100 }));
const scale = computed(() => Math.min((VIEW.w - PAD.left - PAD.right) / room.value.w, (VIEW.h - PAD.top) / room.value.h));
const box = computed(() => {
  const w = room.value.w * scale.value;
  const h = room.value.h * scale.value;
  return { x: PAD.left + (VIEW.w - PAD.left - PAD.right - w) / 2, y: VIEW.h - h, w, h };
});

/** Fills the space from the left with different things until nothing more goes in. */
const standing = computed(() => {
  const out: { card: Card; src: string; x: number; y: number; w: number; h: number }[] = [];
  const used = new Set<string>();
  let x = 0;
  const gap = room.value.w * 0.03;
  for (const card of cards) {
    const photo = card.colours[card.colour]!.photo;
    if (used.has(card.category) || !photo.box || HANGS.has(card.category)) continue;
    const [left, top, right, bottom] = photo.box;
    // The true scale. A photo from the side can look a little larger than the front: it must not leave the space.
    const s = Math.min((photo.mm ?? card.size.w) / photo.w, room.value.h / (photo.h * (bottom - top)), room.value.w / (photo.w * (right - left)));
    const [w, h] = [photo.w * s, photo.h * s];
    const wide = w * (right - left);
    if (x + wide > room.value.w + 1) continue;
    used.add(card.category);
    out.push({ card, src: `${photo.src}${Math.max(w, h) * scale.value > 200 ? "" : "-s"}.avif`, x: x - w * left, y: h * bottom, w, h });
    x += wide + gap;
    if (out.length === 5) break;
  }
  const rest = room.value.w - (x - gap);
  const step = rest / (out.length + 1);
  return out.map((o, i) => ({ ...o, x: box.value.x + (o.x + step * (i + 1)) * scale.value, y: VIEW.h - o.y * scale.value, w: o.w * scale.value, h: o.h * scale.value }));
});
</script>

<template>
  <svg class="drawing" :viewBox="`0 0 ${VIEW.w} ${VIEW.h}`" preserveAspectRatio="xMidYMax meet" role="img" :aria-label="`A space ${length(room.w)} wide and ${length(room.h)} high${standing.length ? `, with ${standing.map((s) => s.card.name).join(', ')} in it` : ''}`">
    <rect class="room" :x="box.x" :y="box.y" :width="box.w" :height="box.h" />
    <image v-for="s in standing" :key="s.card.item" :href="s.src" :x="s.x" :y="s.y" :width="s.w" :height="s.h" />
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
image { transition: opacity var(--quick); }
</style>
