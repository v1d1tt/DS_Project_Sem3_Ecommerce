<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";
import Icon from "./Icon.vue";
import Logo from "./Logo.vue";
import Photo from "./Photo.vue";
import SearchField from "./SearchField.vue";
import { departments, freeFrom, store } from "../shop/catalogue";
import { money } from "../shop/format";
import { account, units } from "../shop/prefs";
import { cartCount, shop } from "../shop/store";

const route = useRoute();
/** On these pages the shopper has chosen already. A phone needs the room; the menu has the departments too. */
const chosen = computed(() => ["product", "cart", "orders", "order"].includes(String(route.name)));
const menu = ref(false);
const at = ref(0);
const panel = ref<HTMLElement>();
const opener = ref<HTMLButtonElement>();
watch(() => route.fullPath, () => { menu.value = false; });

async function toggle() {
  menu.value = !menu.value;
  if (menu.value) { await nextTick(); panel.value?.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true }); }
}
function escape() {
  if (!menu.value) return;
  menu.value = false;
  opener.value?.focus();
}
/** Where the shopper signs in, or their account. */
const way = computed(() => (account.value ? "/account" : "/sign-in"));
const flip = () => { units.value = units.value === "cm" ? "in" : "cm"; };
</script>

<template>
  <header class="no-print" @keydown.esc="escape">
    <div class="line on-dark">
      <div class="wrap">
        <p>Free <span class="wide-only">standard </span>delivery from {{ money(freeFrom).replace(".00", "") }}</p>
        <p class="demo">Demo store. Nothing is sold or charged.</p>
        <div class="right">
          <button type="button" class="units" @click="flip">
            <span class="hide">Units:</span> <span :class="{ on: units === 'cm' }">cm</span> <span :class="{ on: units === 'in' }">in</span> <span class="hide">Now {{ units === "cm" ? "centimetres" : "inches" }}</span>
          </button>
          <RouterLink :to="way" class="phone-only"><span class="who"><span v-if="account" class="hide">Account of </span>{{ account ?? "Sign in" }}</span></RouterLink>
          <RouterLink to="/help" class="wide-only">Help</RouterLink>
          <RouterLink to="/orders" class="wide-only">Track an order</RouterLink>
        </div>
      </div>
    </div>

    <div class="wrap main">
      <button ref="opener" type="button" class="open" :aria-expanded="menu" aria-controls="menu" @click="toggle">
        <Icon :name="menu ? 'close' : 'menu'" /><span>Shop</span>
      </button>
      <RouterLink to="/" class="home" :aria-label="`${store.name}, home page`"><Logo /></RouterLink>
      <SearchField class="find" @focusin="menu = false" />
      <nav class="tools" aria-label="Your things">
        <RouterLink :to="way"><Icon name="user" /><span class="who"><span v-if="account" class="hide">Account of </span>{{ account ?? "Sign in" }}</span></RouterLink>
        <RouterLink to="/saved"><Icon name="heart" /><span>Saved</span> <b v-if="shop?.saved.length" class="num badge">{{ shop.saved.length }}</b></RouterLink>
        <RouterLink to="/cart" class="cart"><Icon name="bag" /><span>Cart</span> <b v-if="cartCount" class="num badge">{{ cartCount }}</b></RouterLink>
      </nav>
    </div>

    <nav class="wrap rows" :class="{ chosen }" aria-label="Departments">
      <RouterLink v-for="d in departments" :key="d.id" :to="`/d/${d.id}`" :class="`rod-${d.rod}`">{{ d.short }}</RouterLink>
      <RouterLink to="/fit" class="fit"><Icon name="ruler" :size="20" />Will it fit?</RouterLink>
    </nav>

    <div :hidden="!menu" id="menu" ref="panel" class="menu">
      <div class="wrap">
        <ul class="stairs">
          <li v-for="(d, i) in departments" :key="d.id" :class="[`rod-${d.rod}`, { on: at === i }]">
            <button type="button" :aria-expanded="at === i" @click="at = i" @mouseenter="at = i"><span class="bar"></span>{{ d.name }}<Icon name="right" :size="18" /></button>
          </li>
        </ul>
        <div class="inside">
          <template v-for="(d, i) in departments" :key="d.id">
            <section v-if="menu" v-show="at === i" :aria-label="d.name">
              <h2><RouterLink :to="`/d/${d.id}`">All {{ d.name.toLowerCase() }}</RouterLink> <span class="num soft">{{ d.count }}</span></h2>
              <ul>
                <li v-for="c in d.categories" :key="c.id">
                  <RouterLink :to="`/d/${d.id}/${c.id}`" :class="`rod-${d.rod}`">
                    <span class="pic"><Photo v-if="c.photo" :photo="c.photo" alt="" sizes="160px" /></span>
                    <span class="name">{{ c.name }}</span>
                  </RouterLink>
                </li>
              </ul>
            </section>
          </template>
          <p class="more"><RouterLink to="/deals">Deals</RouterLink><RouterLink to="/new">New in</RouterLink><RouterLink to="/fit">Will it fit?</RouterLink><RouterLink to="/help">Help</RouterLink></p>
        </div>
      </div>
    </div>
    <div v-if="menu" class="shade" @click="menu = false"></div>
  </header>
</template>

<style scoped>
header { position: relative; z-index: 20; background: var(--ground); border-bottom: 1px solid var(--line); }
.line { background: var(--ink); color: #fff; font-size: var(--t-2); }
.line .wrap { display: flex; align-items: center; gap: 1rem 2rem; min-height: 2.5rem; }
.demo { color: #cdc9d4; }
.right { margin-left: auto; display: flex; align-items: center; gap: 1.25rem; }
.right a { text-decoration: none; min-height: 2rem; display: inline-flex; align-items: center; }
.right a:hover { text-decoration: underline; }
.right .phone-only { display: none; }
.who { max-width: 5rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.units { position: relative; display: inline-flex; border: 1px solid #77717f; border-radius: var(--r); }
.units span { padding: 0.125rem 0.625rem; min-height: 1.625rem; color: #cdc9d4; }
.units .on { background: #fff; color: var(--ink); font-weight: 700; border-radius: 1.5px; }

.main { display: flex; align-items: center; gap: 1rem 1.5rem; padding-block: 0.875rem 0.625rem; }
.open { display: inline-flex; align-items: center; gap: 0.625rem; min-height: 3rem; padding: 0 1rem 0 0.75rem; font-weight: 700; border: 2px solid var(--ink); border-radius: var(--r); }
.open:hover, .open[aria-expanded="true"] { background: var(--ink); color: #fff; }
.home { text-decoration: none; padding: 0.375rem 0; }
.find { max-width: 46rem; margin-inline: auto; }
.tools { display: flex; gap: 0.25rem; }
.tools a { position: relative; display: grid; justify-items: center; align-content: center; min-width: 4rem; min-height: 3rem; font-size: var(--t-1); font-weight: 650; text-decoration: none; border-radius: var(--r); }
.tools a:first-child { width: 5rem; }
.tools a:hover { background: var(--ground-2); }
.badge { position: absolute; top: 0; left: calc(50% + 0.375rem); min-width: 1.25rem; padding: 0 0.3rem; height: 1.25rem; line-height: 1.25rem; text-align: center; border-radius: var(--r); background: var(--rod-2); color: #fff; font-size: var(--t-1); font-weight: 750; }

.rows { display: flex; align-items: stretch; gap: clamp(0.75rem, 1.6vw, 1.75rem); overflow-x: auto; scrollbar-width: none; }
.rows a { flex: none; position: relative; display: inline-flex; align-items: center; gap: 0.375rem; min-height: 2.75rem; padding-bottom: 0.25rem; white-space: nowrap; font-weight: 650; font-size: 0.9375rem; text-decoration: none; }
.rows a::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 5px; border-radius: 1.5px 1.5px 0 0; background: var(--rod, var(--ink)); transform: scaleX(0); transform-origin: 0 50%; transition: transform var(--move) var(--out); }
.rows a:hover::after, .rows .router-link-active::after { transform: none; }
.fit { margin-left: auto; }

.menu { position: absolute; left: 0; right: 0; top: 100%; background: #fff; border-top: 1px solid var(--line); box-shadow: 0 30px 50px -30px rgb(29 26 34 / 0.5); max-height: calc(100dvh - 7rem); overflow: auto; overscroll-behavior: contain; }
.menu > .wrap { display: grid; grid-template-columns: 21rem 1fr; gap: 2.5rem; padding-block: 1.5rem 2rem; }
.stairs button { position: relative; display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 2.75rem; padding: 0 0.75rem; font-weight: 650; border-radius: var(--r); }
.stairs .bar { width: 1.375rem; height: 0.75rem; border-radius: 1.5px; background: var(--rod); transition: width var(--move) var(--out); }
.stairs .icon { margin-left: auto; opacity: 0; }
.stairs .on button { background: var(--wash); }
.stairs .on .bar { width: 2.75rem; }
.stairs .on .icon { opacity: 1; }
.inside h2 { font-size: var(--t-5); margin-bottom: 1rem; }
.inside ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 1rem; }
.inside li a { display: grid; gap: 0.5rem; text-decoration: none; font-weight: 650; }
.pic { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); overflow: hidden; aspect-ratio: 1.15; padding: 0.875rem; background: var(--wash); border-radius: var(--r); }
.pic img { width: 100%; height: 100%; object-fit: contain; object-position: 50% 100%; transition: transform var(--move) var(--out); }
.inside li a:hover img { transform: scale(1.05); }
.inside li a:hover .name { text-decoration: underline; }
.more { display: flex; flex-wrap: wrap; gap: 0.5rem 1.5rem; margin-top: 1.5rem; padding-top: 1rem; border-top: 1px solid var(--line); font-weight: 650; }
.more a { min-height: var(--tap-row); }
.shade { position: fixed; inset: 0; z-index: -1; background: rgb(29 26 34 / 0.35); }

@media (max-width: 64rem) {
  .demo { display: none; }
}
@media (pointer: coarse) {
  .rows a { min-width: 2.75rem; justify-content: center; }
  .units::after { content: ""; position: absolute; inset: -0.5625rem 0; }
  .right { gap: 0.75rem; }
  .right a { min-height: 2.75rem; padding-inline: 0.5rem; margin: -0.125rem -0.5rem -0.125rem 0; }
}
@media (max-width: 52rem) {
  .wide-only, .right .wide-only { display: none; }
  .right .phone-only { display: inline-flex; }
  .main { flex-wrap: wrap; gap: 0.625rem; padding-block: 0.625rem; }
  .open { border: 0; padding: 0; width: 2.75rem; justify-content: center; }
  .find { order: 5; flex-basis: 100%; }
  .tools { margin-left: auto; }
  .tools a { min-width: 2.75rem; }
  .open span, .tools span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .tools a:first-child { display: none; }
  .badge { top: 0.125rem; }
  .rows { margin-inline: 0; padding-inline: var(--side); mask-image: linear-gradient(90deg, #000 calc(100% - 3rem), transparent); }
  .rows.chosen { display: none; }
  .fit { margin-left: 0; order: -1; }
  .menu > .wrap { grid-template-columns: 1fr; gap: 1rem; padding-block: 0.75rem 1.5rem; }
  .menu { max-height: calc(100dvh - 11rem); }
  .stairs { display: grid; grid-template-columns: 1fr 1fr; column-gap: 0.5rem; }
  .stairs button { padding: 0 0.5rem; font-size: 0.9375rem; line-height: 1.2; }
  .stairs .icon { display: none; }
  .stairs .on .bar { width: 1.375rem; }
  .inside ul { grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: 0.75rem; }
}
</style>
