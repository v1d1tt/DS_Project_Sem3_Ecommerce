<script setup lang="ts">
// The photo as large as the real thing. A screen does not know its own size, so the visitor
// holds a bank card against it once. All bank cards have the same size.
// A phone is narrower than a card is long: there the card stands upright and only its top shows.
import { computed, onMounted, ref } from "vue";
import Rod from "./Rod.vue";
import { useBox } from "./useBox";
import type { Photo } from "../engine/types";
import { length } from "../shop/format";
import { dotsPerMm } from "../shop/prefs";

const { photo, name } = defineProps<{ photo: Photo; name: string }>();
const CARD = { w: 85.6, h: 53.98 };
const frame = ref<HTMLElement>();
const box = useBox(frame);
const ratio = ref(1);
const measuring = ref(true);
const upright = computed(() => box.w > 0 && box.w < 480);
/** CSS pixels in one mm. The first guess is right for most phones and close for most laptops. */
const px = ref(5);
onMounted(() => {
  ratio.value = devicePixelRatio;
  measuring.value = dotsPerMm.value === null;
  px.value = dotsPerMm.value === null ? (matchMedia("(pointer: coarse)").matches ? 6 : 5) : dotsPerMm.value / ratio.value;
});
const most = computed(() => (box.w ? Math.min(9, (box.w - 8) / (upright.value ? CARD.h : CARD.w)) : 9));
const done = () => { dotsPerMm.value = px.value * ratio.value; measuring.value = false; };
const shown = computed(() => {
  const [l, , r] = photo.box ?? [0, 0, 1, 1];
  const wide = photo.mm! * px.value;
  return { wide, left: l * wide, mm: photo.mm! * (r - l) };
});
</script>

<template>
  <div class="life">
    <div ref="frame" class="frame" :class="{ measuring, upright }" :tabindex="measuring ? undefined : 0">
      <svg v-if="measuring" class="card" :width="(upright ? CARD.h : CARD.w) * px" :height="(upright ? CARD.w : CARD.h) * px" :viewBox="upright ? `0 0 ${CARD.h} ${CARD.w}` : `0 0 ${CARD.w} ${CARD.h}`" role="img" aria-label="The outline of a bank card">
        <g :transform="upright ? `translate(${CARD.h}) rotate(90)` : undefined"><rect width="85.6" height="53.98" rx="3.2" /><rect class="chip" x="9" y="19" width="12" height="9.5" rx="1.5" /><path d="M9 38h44M9 44h26" /></g>
      </svg>
      <div v-else class="real" :style="{ width: `${Math.max(box.w, shown.wide + 40)}px` }">
        <img :src="`${photo.src}.avif`" :alt="`${name} in its real size`" :width="shown.wide" :height="(shown.wide * photo.h) / photo.w" />
        <svg :width="shown.wide" height="42" aria-hidden="true"><Rod :x="shown.left" :y="4" :mm="shown.mm" :px="px" :label="length(shown.mm)" /></svg>
      </div>
    </div>
    <div v-if="measuring" class="tools">
      <p v-if="upright">Hold a bank card upright against the screen. Move the slider until the outline is as wide as the card.</p>
      <p v-else>Hold a bank card against the screen. Move the slider until the outline has the same size.</p>
      <div class="line"><input v-model.number="px" type="range" min="2.5" :max="most" step="0.01" aria-label="Size of the card on this screen" /><button type="button" class="btn slim" @click="done">It matches</button></div>
    </div>
    <div v-else class="tools"><p>This is the real size on your screen. <button type="button" class="link" @click="measuring = true">Measure the screen again</button></p></div>
  </div>
</template>

<style scoped>
.life { height: 100%; display: grid; grid-template-rows: minmax(0, 1fr) auto; padding: 4.25rem 1rem 1rem; }
.frame { min-height: 0; overflow: auto; display: grid; align-items: end; }
.measuring { place-items: center; overflow: hidden; margin-inline: -1rem; }
.measuring.upright { place-items: start center; }
.card { max-width: none; overflow: visible; }
.card rect { fill: #fff; stroke: var(--ink); stroke-width: 2; vector-effect: non-scaling-stroke; }
.card .chip, .card path { fill: none; stroke: var(--line-2); vector-effect: non-scaling-stroke; stroke-width: 2; }
.real { display: grid; justify-items: center; margin-top: auto; }
.real img { max-width: none; }
.real svg { max-width: none; overflow: visible; }
.tools { display: grid; justify-items: center; gap: 0.625rem; padding-top: 0.75rem; text-align: center; }
.line { display: flex; align-items: center; gap: 1rem; width: min(26rem, 100%); }
.line input { flex: 1; }
</style>
