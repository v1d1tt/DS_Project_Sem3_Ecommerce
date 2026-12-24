<script setup lang="ts">
// One thing in the cart or in the list for later.
import { computed } from "vue";
import Photo from "../parts/Photo.vue";
import Price from "../parts/Price.vue";
import Qty from "../parts/Qty.vue";
import SizeRod from "../parts/SizeRod.vue";
import type { Line } from "../engine/types";
import { colourInfo } from "./lines";
import { store } from "../shop/catalogue";
import { longest, money, sizeText } from "../shop/format";
import { act } from "../shop/say";

const { line, later = false } = defineProps<{ line: Line; later?: boolean }>();
const to = computed(() => colourInfo(line));
const kind = computed(() => [line.colour_name, line.size_name].filter(Boolean).join(", "));
const out = computed(() => line.qty === 0 && !later);
const remove = () => act({ type: later ? "remove-later" : "remove", sku: line.sku }, `${line.name} was removed.`, "undo");
</script>

<template>
  <li class="item" :class="`rod-${line.size_class}`">
    <RouterLink class="pic" :to="to" tabindex="-1" aria-hidden="true"><Photo :photo="line.photo" alt="" sizes="(max-width: 40rem) 88px, 128px" /></RouterLink>
    <div class="what">
      <SizeRod class="rod" :rod="line.size_class" :mm="longest(line.size)" />
      <h3><RouterLink :to="to" class="tap">{{ line.name }}</RouterLink></h3>
      <p>{{ kind }}</p>
      <p class="soft num">{{ sizeText(line.size) }}</p>
      <p v-if="out" class="wrong">Now sold out. Save it for later or remove it.</p>
      <p v-else-if="line.stock <= store.lowStock && !later" class="wrong">Only {{ line.stock }} left</p>
    </div>
    <div class="cost">
      <Price :price="later || out ? line.price : line.total" :was="line.was ? line.was * Math.max(1, line.qty) : null" />
      <p v-if="line.qty > 1 && !later" class="soft small num">{{ money(line.price) }} each</p>
    </div>
    <div class="do">
      <Qty v-if="!later && !out" :value="line.qty" :max="line.max" :label="`Quantity of ${line.name}`" @change="(qty) => act({ type: 'qty', sku: line.sku, qty })" />
      <button v-if="later" type="button" class="btn line slim" :disabled="line.stock === 0" @click="act({ type: 'to-cart', sku: line.sku }, `${line.name} is back in your cart.`, 'undo')">{{ line.stock ? "Move to cart" : "Sold out" }}</button>
      <button v-else type="button" class="link" @click="act({ type: 'later', sku: line.sku }, `${line.name} is saved for later.`, 'undo')">Save for later</button>
      <button type="button" class="link" :aria-label="`Remove ${line.name}`" @click="remove">Remove</button>
    </div>
  </li>
</template>

<style scoped>
.item { display: grid; grid-template-columns: 8.5rem minmax(0, 1fr) auto; gap: 0.75rem 1.5rem; padding: 1.5rem 0; border-top: 1px solid var(--line); }
.pic { grid-row: span 2; width: 8.5rem; height: 8.5rem; padding: 0.75rem; background: var(--wash); border-radius: var(--r); }
.pic img { width: 100%; height: 100%; object-fit: contain; }
.what { display: grid; gap: 0.125rem; justify-items: start; align-content: start; }
.rod { width: 11rem; margin-bottom: 0.25rem; }
h3 a { text-decoration: none; }
h3 a:hover { text-decoration: underline; }
.cost { text-align: right; }
.do { grid-column: 2 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.25rem; align-self: end; }
.do .link { font-size: var(--t-2); min-height: 2rem; }
@media (max-width: 40rem) {
  .item { grid-template-columns: 5.75rem minmax(0, 1fr); gap: 0.75rem 1rem; }
  .pic { width: 5.75rem; height: 5.75rem; padding: 0.5rem; grid-row: span 2; }
  .cost { grid-column: 2; text-align: left; }
  .do { grid-column: 1 / -1; }
}
</style>
