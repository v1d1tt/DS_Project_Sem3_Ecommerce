<script setup lang="ts">
// Products next to each other on one floor at one scale.
import type { StandingRow } from "../shop/catalogue";
defineProps<{ row: StandingRow; place?: "xMinYMax" | "xMidYMax" | "xMaxYMax" }>();
</script>

<template>
  <svg class="standing" :viewBox="`0 ${-row.h} ${row.w} ${row.h}`" :preserveAspectRatio="`${place ?? 'xMaxYMax'} meet`" aria-hidden="true">
    <image v-for="i in row.items" :key="i.src" :href="`${i.src}-s.avif`" :x="i.x" :y="i.y" :width="i.w" :height="i.h" />
  </svg>
</template>
