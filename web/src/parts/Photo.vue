<script setup lang="ts">
import { computed } from "vue";
import type { Photo } from "../engine/types";

const { photo, alt, sizes = "50vw", eager = false } = defineProps<{ photo: Photo; alt: string; sizes?: string; eager?: boolean }>();
// Long side of the small file, see scripts/photos/build.ts.
const small = computed(() => Math.min(photo.w, Math.round((photo.w * (photo.kind === "main" || photo.kind === "scene" ? 480 : 220)) / Math.max(photo.w, photo.h))));
</script>

<template>
  <img
    :src="`${photo.src}.avif`"
    :srcset="`${photo.src}-s.avif ${small}w, ${photo.src}.avif ${photo.w}w`"
    :sizes="sizes" :width="photo.w" :height="photo.h" :alt="alt"
    :loading="eager ? 'eager' : 'lazy'" :fetchpriority="eager ? 'high' : 'auto'" decoding="async"
  />
</template>
