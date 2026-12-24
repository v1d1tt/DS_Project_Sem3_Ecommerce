<script setup lang="ts">
// The ways to deliver this cart, with the days they take.
import { computed, onMounted, ref } from "vue";
import type { Cart } from "../engine/types";
import { arrival } from "../product/facts";
import { dayText, money } from "../shop/format";
import { act } from "../shop/say";

const { cart } = defineProps<{ cart: Cart }>();
/** One way is no choice. */
const only = computed(() => (cart.delivery.length === 1 ? cart.delivery[0]! : null));
const now = ref<number | null>(null);
onMounted(() => { now.value = Date.now(); });
const when = (days: [number, number]) => (now.value === null ? `${days[0]} to ${days[1]} working days` : arrival(now.value, days).map(dayText).join(" to "));
</script>

<template>
  <div v-if="only" class="only">
    <p class="label">Delivery</p>
    <p class="name">{{ only.name }}</p>
    <p class="price num">{{ only.free ? "Free" : money(only.price) }}</p>
    <p class="when">{{ when(only.days) }}<template v-if="cart.large">. Your cart has a large or heavy item, so two people will carry it into the room you choose.</template></p>
  </div>
  <fieldset v-else class="ways">
    <legend class="label">Delivery</legend>
    <label v-for="d in cart.delivery" :key="d.id" :class="{ on: d.on }">
      <input type="radio" name="delivery" :value="d.id" :checked="d.on" @change="act({ type: 'delivery', id: d.id })" />
      <span class="name">{{ d.name }}</span>
      <span class="price num">{{ d.free ? "Free" : money(d.price) }}</span>
      <span class="when">{{ when(d.days) }}</span>
    </label>
  </fieldset>
</template>

<style scoped>
.ways { display: grid; gap: 0.5rem; }
legend { padding: 0; margin-bottom: 0.5rem; }
label { display: grid; grid-template-columns: auto 1fr auto; gap: 0 0.75rem; align-items: center; padding: 0.625rem 0.875rem; background: #fff; border-radius: var(--r); box-shadow: inset 0 0 0 2px var(--line-2); cursor: pointer; transition: box-shadow var(--quick); }
label:hover { box-shadow: inset 0 0 0 2px var(--soft); }
.on, .on:hover { box-shadow: inset 0 0 0 3px var(--ink); }
label:has(:focus-visible) { outline: 3px solid var(--ink); outline-offset: 2px; }
input { width: 1.125rem; height: 1.125rem; }
input:focus-visible { outline: 0; box-shadow: none; }
.name, .price { font-weight: 700; }
.only { display: grid; grid-template-columns: 1fr auto; gap: 0 0.75rem; }
.only > .label, .only > .when { grid-column: 1 / -1; }
.when { grid-column: 2 / -1; font-size: var(--t-2); color: var(--soft); }
</style>
