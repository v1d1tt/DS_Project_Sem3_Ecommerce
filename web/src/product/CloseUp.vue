<script setup lang="ts">
// One photo as large as the window allows. A click shows it at twice the size.
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { around, swipe } from "./photos";
import Icon from "../parts/Icon.vue";
import Photo from "../parts/Photo.vue";
import type { Photo as PhotoFacts } from "../engine/types";

const { photos, alts } = defineProps<{ photos: PhotoFacts[]; alts: string[] }>();
const at = defineModel<number>("at", { required: true });
const box = useTemplateRef<HTMLDialogElement>("box");
const view = useTemplateRef<HTMLElement>("view");
const photo = computed(() => photos[at.value]!);
const zoomed = ref(false);
watch(at, () => { zoomed.value = false; });

const go = (by: 1 | -1) => { at.value = around(at.value, by, photos.length); };
const swiping = swipe((by) => { if (!zoomed.value) go(by); });

async function zoom(e: MouseEvent) {
  const frame = view.value!.getBoundingClientRect();
  // A key has no point on the photo, so it takes the middle.
  const x = e.detail ? e.clientX - frame.left : frame.width / 2;
  const y = e.detail ? e.clientY - frame.top : frame.height / 2;
  zoomed.value = !zoomed.value;
  await nextTick();
  // At twice the size, this keeps the point under the pointer.
  if (zoomed.value) view.value!.scrollTo(x, y);
}

defineExpose({ open: () => box.value!.showModal() });
</script>

<template>
  <dialog ref="box" class="close-up" aria-label="Close-up" @close="zoomed = false" @keydown.left.prevent="go(-1)" @keydown.right.prevent="go(1)">
    <p class="count num" aria-live="polite">Photo {{ at + 1 }} of {{ photos.length }}</p>
    <button type="button" class="key shut" aria-label="Close" autofocus @click="box!.close()"><Icon name="close" /></button>
    <button v-if="photos.length > 1" type="button" class="key prev" aria-label="Previous photo" @click="go(-1)"><Icon name="left" /></button>
    <div ref="view" class="view">
      <button type="button" class="pic" :class="{ zoomed }" :aria-label="`${zoomed ? 'Zoom out of' : 'Zoom in on'} ${alts[at]}`" v-on="swiping" @click="zoom">
        <Photo :key="photo.src" class="full" :photo="photo" :alt="alts[at]!" sizes="200vw" eager />
      </button>
    </div>
    <button v-if="photos.length > 1" type="button" class="key next" aria-label="Next photo" @click="go(1)"><Icon name="right" /></button>
  </dialog>
</template>

<style scoped>
.close-up { width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0.75rem; border: 0; border-radius: 0; background: #fff; color: var(--ink); overflow: hidden; }
.close-up[open] { display: grid; grid-template: "count count shut" auto "prev view next" minmax(0, 1fr) / auto minmax(0, 1fr) auto; gap: 0.75rem; align-items: center; }
:global(html:has(.close-up[open])) { overflow: hidden; }
.count { grid-area: count; font-size: var(--t-4); font-weight: 750; }
.key { display: grid; place-items: center; width: 3rem; height: 3rem; background: #fff; border: 2px solid var(--ink); border-radius: var(--r); }
.key:hover { background: var(--ink); color: #fff; }
.shut { grid-area: shut; background: var(--ink); color: #fff; }
.shut:hover { background: var(--ink-2); }
.prev { grid-area: prev; }
.next { grid-area: next; }
.view { grid-area: view; align-self: stretch; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.pic { display: block; width: 100%; height: 100%; cursor: zoom-in; touch-action: pan-y pinch-zoom; -webkit-tap-highlight-color: transparent; }
.pic.zoomed { width: 200%; height: 200%; cursor: zoom-out; touch-action: auto; }
.pic:focus-visible { outline-offset: -3px; box-shadow: none; }
.full { width: 100%; height: 100%; object-fit: contain; animation: fade var(--quick) ease-out; }
@keyframes fade { from { opacity: 0; } }
@media (max-width: 40rem) {
  .close-up[open] { grid-template: "count shut" auto "view view" minmax(0, 1fr) "prev next" auto / 1fr 1fr; }
  .shut { justify-self: end; }
  .prev { justify-self: end; }
  .next { justify-self: start; }
}
</style>
