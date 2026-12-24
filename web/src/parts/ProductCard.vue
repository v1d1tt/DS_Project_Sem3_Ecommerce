<script setup lang="ts">
import { computed, ref } from "vue";
import CompareButton from "./CompareButton.vue";
import Icon from "./Icon.vue";
import Photo from "./Photo.vue";
import Price from "./Price.vue";
import SaveButton from "./SaveButton.vue";
import SizeRod from "./SizeRod.vue";
import Stars from "./Stars.vue";
import type { Card } from "../engine/types";
import { longest, sizeText } from "../shop/format";
import { act } from "../shop/say";
import { morph } from "../shop/morph";

const { card, sizes = "(max-width: 40rem) 46vw, (max-width: 75rem) 30vw, 22vw", eager = false, level = 3 } = defineProps<{ card: Card; sizes?: string; eager?: boolean; level?: 2 | 3 }>();
const picked = ref<number | null>(null);
const at = computed(() => picked.value ?? card.colour);
const colour = computed(() => card.colours[at.value]!);
const to = computed(() => ({ path: `/p/${card.slug}`, query: at.value === 0 ? {} : { colour: colour.value.id } }));
const tile = ref<HTMLElement>();
/** A mouse has been here. Only then the photo of the product in a room loads: a finger never sees it. */
const visited = ref(false);
const visit = (e: PointerEvent) => { if (e.pointerType === "mouse") visited.value = true; };
const add = () => act({ type: "add", sku: `${card.item}-${colour.value.id}`, qty: 1 }, `${card.name} is in your cart.`, "undo");
</script>

<template>
  <article class="card" :class="[`rod-${card.size_class}`, { out: colour.stock === 'out' }]" @pointerenter="visit">
    <div ref="tile" class="tile">
      <Photo class="cut" :photo="colour.photo" alt="" :sizes="sizes" :room="0.82" :eager="eager" />
      <Photo v-if="colour.scene && visited" class="scene" :photo="colour.scene" alt="" :sizes="sizes" />
      <p v-if="card.was || card.is_new || colour.stock === 'out'" class="flag">
        <template v-if="colour.stock === 'out'">Sold out</template>
        <template v-else-if="card.was">{{ Math.round((1 - card.price / card.was) * 100) }}% off</template>
        <template v-else>New</template>
      </p>
      <SaveButton class="keep" :item="card.item" :name="card.name" />
      <CompareButton class="keep second" :item="card.item" :name="card.name" />
      <button v-if="card.sizes === 0 && colour.stock !== 'out'" type="button" class="add" :aria-label="`Add ${card.name} to cart`" @click="add"><Icon name="plus" :size="20" /><span>Add to cart</span></button>
    </div>
    <SizeRod class="rod" :rod="card.size_class" :mm="longest(card.size)" />
    <component :is="`h${level}`" class="name"><RouterLink :to="to" @click="morph(tile)">{{ card.name }}</RouterLink></component>
    <p class="measure num">{{ sizeText(card.size) }}</p>
    <Price :price="card.price" :was="card.was" :from="card.price_from" />
    <div class="foot">
      <Stars v-if="card.reviews" :rating="card.rating" :count="card.reviews" />
      <span v-else class="soft small">No reviews yet</span>
      <span v-if="card.colours.length > 1" class="colours" role="group" :aria-label="`Colours of ${card.name}`">
        <button v-for="(c, i) in card.colours.slice(0, 5)" :key="c.id" type="button" :aria-label="c.name" :aria-pressed="i === at" :title="c.name" @click="picked = i" @mouseenter="picked = i">
          <svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true"><rect x=".5" y=".5" width="19" height="11" rx="1.5" :fill="c.swatch" stroke="#1d1a22" stroke-opacity=".28" /></svg>
        </button>
        <span v-if="card.colours.length > 3" class="more num">+{{ card.colours.length - 3 }}<span class="hide"> more colours</span></span>
      </span>
    </div>
  </article>
</template>

<style scoped>
.card { position: relative; display: grid; align-content: start; gap: 0.25rem; min-width: 0; }
.tile { position: relative; overflow: hidden; aspect-ratio: 1; padding: 11% 9% 9%; background: var(--wash); border-radius: var(--r); }
.cut { width: 100%; height: 100%; object-fit: contain; object-position: 50% 100%; transition: transform var(--move) var(--out), opacity var(--move); }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity var(--move); }
.rod { margin-top: 0.5rem; }
.name { font-size: var(--t-3); font-weight: 650; }
.name a { text-decoration: none; }
/* The whole card is the link. Buttons sit above it. */
.name a::after { content: ""; position: absolute; inset: 0; z-index: 1; border-radius: var(--r); }
.name a:focus-visible { outline: 0; box-shadow: none; }
.name a:focus-visible::after { outline: 3px solid var(--ink); outline-offset: 3px; }
.card:hover .name a { text-decoration: underline; }
.measure { font-size: var(--t-1); color: var(--soft); }
.flag { position: absolute; left: 0; top: 0; padding: 0.25rem 0.625rem; font-size: var(--t-2); font-weight: 750; background: var(--ink); color: #fff; border-radius: 0 0 var(--r) 0; }
.keep { position: absolute; z-index: 2; right: 0.125rem; top: 0.125rem; }
.second { inset: auto auto 0.5rem 0.5rem; }
.second:not(.on) { display: none; }
.add { position: absolute; z-index: 2; right: 0.5rem; bottom: 0.5rem; display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem; min-width: 2.75rem; height: 2.75rem; padding: 0 0.625rem; background: var(--ink); color: #fff; font-weight: 700; font-size: var(--t-2); border-radius: var(--r); transition: background var(--quick), transform var(--move) var(--out), opacity var(--quick); }
.add:hover { background: var(--ink-2); }
.add span { display: none; }
.foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 0.5rem; min-height: 1.75rem; }
.colours { position: relative; z-index: 2; display: flex; min-width: 0; }
.colours button { display: grid; place-items: center; min-width: 1.75rem; height: 1.75rem; border-bottom: 3px solid transparent; }
.colours [aria-pressed="true"] { border-color: var(--ink); }
.more { display: none; align-self: center; padding-left: 0.5rem; font-size: var(--t-2); font-weight: 650; }
/* A finger needs more room than a mouse: three large buttons, and the rest as a number. */
@media (pointer: coarse) {
  .foot { gap: 0; }
  .colours { margin-left: -0.75rem; }
  .colours button { min-width: var(--tap); height: var(--tap); border: 0; }
  .colours [aria-pressed="true"] svg { outline: 2px solid var(--ink); outline-offset: 3px; border-radius: 1px; }
  .colours button:nth-child(n + 4) { display: none; }
  .more { display: inline; }
}
.out .cut { opacity: 0.55; }
@media (hover: hover) and (min-width: 48rem) {
  .second { inset: 3rem 0.125rem auto auto; }
  .second:not(.on) { display: grid; opacity: 0; }
  .card:hover .second, .second:focus-visible { opacity: 1; }
  .add { opacity: 0; transform: translateY(0.375rem); }
  .add span { display: inline; }
  .card:hover .add, .add:focus-visible { opacity: 1; transform: none; }
  .tile:hover .scene { opacity: 1; }
  @starting-style { .tile:hover .scene { opacity: 0; } }
  .card:hover .cut { transform: scale(1.03); }
}
</style>
