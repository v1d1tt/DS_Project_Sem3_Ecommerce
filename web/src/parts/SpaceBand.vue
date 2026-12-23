<script setup lang="ts">
// The green band with a free space: the question on the left, the drawing on the right.
import SpaceDrawing from "./SpaceDrawing.vue";
import type { Card, Space } from "../engine/types";
defineProps<{ space: Space; cards: Card[]; picked?: Card[] }>();
</script>

<template>
  <section class="band rod-6 on-dark">
    <div class="wrap">
      <div class="ask"><slot /></div>
      <SpaceDrawing class="drawing" :space="space" :cards="cards" :picked="picked" />
    </div>
  </section>
</template>

<style scoped>
.band { background: var(--rod); color: var(--on); }
.wrap { display: grid; grid-template-columns: minmax(20rem, 5fr) 7fr; gap: clamp(1.5rem, 5vw, 5rem); align-items: end; }
.ask { display: grid; gap: 1.25rem; justify-items: start; align-self: center; padding-block: clamp(2.5rem, 5vw, 4.5rem); }
.ask :slotted(h1), .ask :slotted(h2) { font-size: var(--t-8); font-weight: 800; letter-spacing: -0.03em; line-height: 0.95; }
.ask :slotted(p) { max-width: 26rem; font-size: var(--t-4); }
.drawing { width: 100%; height: clamp(20rem, 36vw, 32rem); }
@media (max-width: 52rem) { .wrap { grid-template-columns: 1fr; gap: 0; } .ask { padding-bottom: 1.5rem; } .drawing { height: auto; aspect-ratio: 700 / 460; } }
</style>
