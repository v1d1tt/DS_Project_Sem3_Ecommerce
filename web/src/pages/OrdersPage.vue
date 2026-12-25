<script setup lang="ts">
// All orders of the account or of the guest, the newest first.
import { computed } from "vue";
import { largest, standing } from "../cart/lines";
import StepRod from "../orders/StepRod.vue";
import { useAgain } from "../orders/again";
import { isOpen, sentenceOf } from "../orders/steps";
import PageHead from "../parts/PageHead.vue";
import CardRow from "../parts/CardRow.vue";
import Standing from "../parts/Standing.vue";
import { myOrders as orders } from "../shop/account";
import { dateText, money, plural } from "../shop/format";
import { account, accounts } from "../shop/prefs";
import { shop } from "../shop/store";

/** This browser has an account, and nobody is signed in. */
const out = computed(() => !account.value && accounts.value.length > 0);
const line = computed(() => {
  const open = orders.value.filter(isOpen).length;
  return open ? `${plural(open, "order")} on the way to you.` : "All your orders are delivered or closed.";
});
const lines = computed(() => orders.value.flatMap((o) => o.lines));
const again = useAgain();
</script>

<template>
  <div>
    <PageHead v-if="shop && !orders.length" stairs title="No orders yet" :line="out ? 'You are signed out. The orders of an account show when you sign in.' : 'Your orders will appear here. You can track, cancel, return or repeat them.'">
      <p class="start"><RouterLink v-if="out" class="btn" to="/sign-in">Sign in</RouterLink><RouterLink class="btn" :class="{ line: out }" to="/search">Browse all products</RouterLink></p>
    </PageHead>
    <PageHead v-else :rod="lines.length ? largest(lines) : undefined" title="Your orders" low :line="shop ? line : undefined" :row="lines.length ? standing(lines) : undefined" :pair="lines.length ? standing(lines, 2, 1.7) : undefined" />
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
            <RouterLink class="btn slim" :to="`/orders/${o.number}`">{{ isOpen(o) ? "Track order" : "View order" }}</RouterLink>
            <button type="button" class="btn line slim" @click="again(o.number)">Buy again</button>
          </div>
        </li>
      </ul>
      <div v-else-if="!shop" aria-busy="true" class="blank"></div>
      <CardRow v-else-if="shop.recent.length" class="recent" title="Recently viewed" :cards="shop.recent" />
    </div>
  </div>
</template>

<style scoped>
.start { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.25rem; }
.recent { margin-top: clamp(2.5rem, 5vw, 4rem); }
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
