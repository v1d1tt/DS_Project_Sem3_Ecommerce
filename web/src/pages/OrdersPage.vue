<script setup lang="ts">
// All orders from this browser, the newest first.
import { computed } from "vue";
import { useRouter } from "vue-router";
import { largest, standing } from "../cart/lines";
import StepRod from "../orders/StepRod.vue";
import { isOpen, sentenceOf } from "../orders/steps";
import PageHead from "../parts/PageHead.vue";
import Standing from "../parts/Standing.vue";
import { dateText, money, plural } from "../shop/format";
import { act } from "../shop/say";
import { shop } from "../shop/store";

const router = useRouter();
const orders = computed(() => shop.value?.orders ?? []);
const line = computed(() => {
  const open = orders.value.filter(isOpen).length;
  return open ? `${plural(open, "order")} on the way to you.` : "Everything is delivered or closed.";
});
async function again(number: string) {
  if (await act({ type: "reorder", number }, "The same things are in your cart.", "undo")) void router.push("/cart");
}
</script>

<template>
  <div>
    <PageHead v-if="shop && !orders.length" :rod="9" title="No orders yet" line="After your first order you can track it here, cancel it, send it back or buy it again.">
      <p class="start"><RouterLink class="btn" to="/search">Browse all products</RouterLink></p>
    </PageHead>
    <PageHead v-else :rod="9" title="Your orders" low :line="shop ? line : undefined" />
    <div class="wrap">
      <ul v-if="orders.length" class="orders">
        <li v-for="o in orders" :key="o.number">
          <div :class="`rod-${largest(o.lines)}`" class="pic"><Standing :row="standing(o.lines, 4, 2.6)" place="xMidYMax" /></div>
          <div class="what">
            <h2><RouterLink :to="`/orders/${o.number}`">{{ sentenceOf(o) }}</RouterLink></h2>
            <StepRod :order="o" small />
            <p><span class="num">{{ o.number }}</span>, {{ dateText(o.at) }}. {{ o.lines.map((l) => l.name).join(", ") }}</p>
          </div>
          <div class="do">
            <strong class="num">{{ money(o.total) }}</strong>
            <RouterLink class="btn slim" :to="`/orders/${o.number}`">{{ isOpen(o) ? "Track it" : "Open it" }}</RouterLink>
            <button type="button" class="btn line slim" @click="again(o.number)">Buy again</button>
          </div>
        </li>
      </ul>
      <div v-else-if="!shop" aria-busy="true" class="blank"></div>
    </div>
  </div>
</template>

<style scoped>
.start { margin-top: 1.25rem; }
.orders { margin-top: 1rem; }
.orders li { display: grid; grid-template-columns: 15rem minmax(0, 1fr) 9rem; gap: 2rem; align-items: center; padding: 1.5rem 0; border-bottom: 1px solid var(--line); }
.pic { height: 8.5rem; padding: 0.75rem 0.75rem 0; background: var(--wash); border-radius: var(--r); }
.pic svg { width: 100%; height: 100%; }
.what { display: grid; gap: 0.75rem; }
h2 { font-size: var(--t-5); }
h2 a { text-decoration: none; }
h2 a:hover { text-decoration: underline; }
.what p { color: var(--soft); font-size: var(--t-2); }
.do { display: grid; gap: 0.5rem; text-align: right; }
.do strong { font-size: var(--t-4); }
.blank { height: 8.5rem; margin-top: 2.5rem; background: var(--ground-2); border-radius: var(--r); }
@media (max-width: 52rem) { .orders li { grid-template-columns: minmax(0, 1fr); gap: 1rem; } .do { grid-template-columns: 1fr auto auto; align-items: center; text-align: left; } }
</style>
