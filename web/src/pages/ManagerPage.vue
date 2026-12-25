<script setup lang="ts">
// The other side of the shop: pack orders, keep the shelves full, look at the sales. It asks for the demo sign-in first.
import { computed } from "vue";
import { useRoute } from "vue-router";
import PackDesk from "../manager/PackDesk.vue";
import SalesDesk from "../manager/SalesDesk.vue";
import StockDesk from "../manager/StockDesk.vue";
import PageHead from "../parts/PageHead.vue";
import SignIn from "../parts/SignIn.vue";
import { useDesk } from "../manager/desk";
import { known, manager } from "../shop/prefs";
import { say } from "../shop/say";

const route = useRoute();
const desk = useDesk();
const view = computed(() => (route.query.view === "stock" || route.query.view === "sales" ? route.query.view : "orders"));
const views = computed(() => [
  { id: "orders", name: "Orders", count: desk.value?.queue.length, to: "/manager" },
  { id: "stock", name: "Stock and prices", count: undefined, to: "/manager?view=stock" },
  { id: "sales", name: "Sales", count: undefined, to: "/manager?view=sales" },
]);
function enter() {
  manager.value = true;
  // The desk takes the place of the form at the same address, so the router does not scroll.
  scrollTo(0, 0);
  say("You are signed in as the store manager.");
}
function leave() {
  manager.value = false;
  say("You are signed out of the store manager.");
}
</script>

<template>
  <div>
    <template v-if="!manager || !desk">
      <PageHead title="Store manager" line="Orders to pack, stock, prices and sales." low stairs />
      <div v-if="known && !manager" class="wrap way-in"><SignIn manager @done="enter" /></div>
    </template>
    <template v-else>
      <div class="bar" data-bar>
        <div class="wrap">
          <p class="name">Store manager</p>
          <nav aria-label="Store manager"><ul><li v-for="v in views" :key="v.id"><RouterLink :to="v.to" :class="{ on: v.id === view }" :aria-current="v.id === view ? 'page' : undefined">{{ v.name }}<span v-if="v.count" class="num count">{{ v.count }}</span></RouterLink></li></ul></nav>
          <button type="button" class="link small" @click="leave">Sign out</button>
        </div>
      </div>
      <PackDesk v-if="view === 'orders'" />
      <StockDesk v-else-if="view === 'stock'" />
      <SalesDesk v-else />
    </template>
  </div>
</template>

<style scoped>
.bar { border-bottom: 1px solid var(--line); }
.bar .wrap { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 2rem; }
.name { font-size: var(--t-5); font-weight: 750; padding-block: 0.75rem; }
.way-in { margin-top: clamp(1.5rem, 3vw, 2.5rem); }
nav { margin-left: auto; }
ul { display: flex; gap: 0.25rem 1.75rem; }
nav a { display: flex; align-items: center; gap: 0.5rem; min-height: 3.5rem; font-weight: 650; text-decoration: none; box-shadow: inset 0 0 0 var(--ink); }
nav a:hover { box-shadow: inset 0 -3px 0 var(--line-2); }
nav .on, nav .on:hover { box-shadow: inset 0 -4px 0 var(--ink); }
.count { min-width: 1.5rem; padding: 0 0.375rem; border-radius: var(--r); background: var(--ink); color: #fff; font-size: var(--t-1); text-align: center; line-height: 1.5rem; }
/* On a phone the way out stands next to the name, and the three views have their own line. */
@media (max-width: 48rem) { .bar .wrap { align-items: baseline; } .name { padding-bottom: 0; } nav { order: 1; flex-basis: 100%; overflow-x: auto; scrollbar-width: none; margin-inline: calc(var(--side) * -1); padding-inline: var(--side); } nav a { white-space: nowrap; min-height: 3rem; } }
</style>
