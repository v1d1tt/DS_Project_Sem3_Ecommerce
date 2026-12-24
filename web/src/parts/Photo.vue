<script setup lang="ts">
import { computed } from "vue";
import type { Photo } from "../engine/types";

/** `room`: the photo is not cropped. It stands in a square that takes this share of `sizes`, so a tall photo is less wide. */
const { photo, alt, sizes = "50vw", room = 0, eager = false } = defineProps<{ photo: Photo; alt: string; sizes?: string; room?: number; eager?: boolean }>();
/** The width of a file whose long side is this long. */
const at = (side: number) => Math.min(photo.w, Math.round((photo.w * side) / Math.max(photo.w, photo.h)));
// The long sides stand in scripts/photos/build.ts.
const files = computed(() => {
  const tiny = photo.kind === "main" || photo.kind === "scene";
  return `${tiny ? `${photo.src}-t.avif ${at(240)}w, ` : ""}${photo.src}-s.avif ${at(tiny ? 480 : 220)}w, ${photo.src}.avif ${photo.w}w`;
});
const wide = computed(() => {
  const share = room * Math.min(1, photo.w / photo.h);
  return room ? sizes.replace(/([\d.]+)(vw|rem)(?!\))/g, (_, n: string, unit: string) => `${(Number(n) * share).toFixed(1)}${unit}`) : sizes;
});
</script>

<template>
  <img
    :src="`${photo.src}.avif`"
    :srcset="files"
    :sizes="wide" :width="photo.w" :height="photo.h" :alt="alt"
    :loading="eager ? 'eager' : 'lazy'" :fetchpriority="eager ? 'high' : undefined" decoding="async"
  />
</template>
