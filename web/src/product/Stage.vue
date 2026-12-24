<script setup lang="ts">
// One photo. A main photo gets rods along the sides that it shows at their true length, or a scale bar.
import { computed, ref } from "vue";
import Rod from "./Rod.vue";
import { useBox } from "./useBox";
import Photo from "../parts/Photo.vue";
import type { Photo as PhotoFacts, Size } from "../engine/types";
import type { Side } from "../shop/product";
import { length } from "../shop/format";

const { photo, size, sides, alt } = defineProps<{ photo: PhotoFacts; size: Size; sides: { across: Side | null; up: Side | null }; alt: string }>();
const frame = ref<HTMLElement>();
const box = useBox(frame);
const cut = computed(() => photo.kind === "main");

/** How far down a flat photo lies in the frame: 0 is the top, 1 the lower edge. The same number is in the style. */
const DOWN = 0.62;
/** Where the product stands in the frame, in pixels. */
const drawn = computed(() => {
  if (!box.w || !cut.value || !photo.mm) return null;
  const s = Math.min(box.w / photo.w, box.h / photo.h);
  const [l, t, r, b] = photo.box ?? [0, 0, 1, 1];
  const left = (box.w - photo.w * s) / 2 + l * photo.w * s;
  const floor = (box.h - photo.h * s) * DOWN + b * photo.h * s;
  const px = (photo.w * s) / photo.mm;
  const wide = (r - l) * photo.w * s;
  const { across, up } = sides;
  // A larger size of the same thing uses the same photo, so the photo gets another scale.
  const more = across ? size[across] / (wide / px) : 1;
  const bar = [1000, 500, 200, 100, 50, 20, 10].find((mm) => mm * px <= Math.max(48, wide * 0.45)) ?? 10;
  return {
    left, floor, high: (b - t) * photo.h * s,
    across: across ? { mm: size[across], px: px / more, label: `${across.toUpperCase()} ${length(size[across])}` } : { mm: bar, px, label: length(bar) },
    up: up ? { mm: size[up], px: across ? px / more : px, label: `${up.toUpperCase()} ${length(size[up])}` } : null,
  };
});
</script>

<template>
  <div class="stage" :class="photo.kind">
    <div ref="frame" class="frame">
      <Photo :key="photo.src" class="shot" :photo="photo" :alt="alt" sizes="(max-width: 64rem) 92vw, 46rem" eager />
      <svg v-if="drawn" :key="`rods-${photo.src}`" class="rods" aria-hidden="true">
        <Rod :x="drawn.left" :y="drawn.floor + 14" :mm="drawn.across.mm" :px="drawn.across.px" :label="drawn.across.label" />
        <Rod v-if="drawn.up" up :x="drawn.left - 28" :y="drawn.floor" :mm="drawn.up.mm" :px="drawn.up.px" :label="drawn.up.label" />
      </svg>
    </div>
  </div>
</template>

<style scoped>
.stage { height: 100%; padding: 4.25rem 3.75rem 4.25rem; }
.frame { position: relative; width: 100%; height: 100%; }
.shot { width: 100%; height: 100%; object-fit: contain; object-position: 50% 62%; view-transition-name: product-photo; }
.rods { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.angle, .detail { padding: 0; background: #fff; }
.angle .shot, .detail .shot { object-position: 50% 50%; }
.scene { padding: 0; }
.scene .shot { object-fit: cover; object-position: 50% 50%; }
/* The space under the product lets the lower rod end above the mark that enlarges the photo. */
@media (max-width: 64rem) { .stage.main { padding-bottom: 5rem; } }
/* The controls stand above the photo, and the rods fit to its left and below it. */
@media (max-width: 40rem) { .stage.main { padding: 4.25rem 1.75rem 3.5rem 3.75rem; } }
</style>
