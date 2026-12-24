<script setup lang="ts">
// The cart: what is in it, how large it all is, what it costs and when it comes.
import { computed, onMounted, shallowRef, watch } from "vue";
import CartLine from "../cart/CartLine.vue";
import DeliveryChoices from "../cart/DeliveryChoices.vue";
import PromoCode from "../cart/PromoCode.vue";
import Sums from "../cart/Sums.vue";
import { largest, standing } from "../cart/lines";
import CardRow from "../parts/CardRow.vue";
import GrowRod from "../parts/GrowRod.vue";
import Icon from "../parts/Icon.vue";
import PageHead from "../parts/PageHead.vue";
import type { Card } from "../engine/types";
import { freeFrom } from "../shop/catalogue";
import { length, longest, money, plural, weight } from "../shop/format";
import { act } from "../shop/say";
import { engine, shop } from "../shop/store";

const cart = computed(() => shop.value?.cart);
const lines = computed(() => cart.value?.lines ?? []);
const line = computed(() => {
  if (!cart.value?.count) return "";
  return `${plural(cart.value.count, "item")}${cart.value.g ? `, ${weight(cart.value.g)} in total` : ""}. The longest side is ${length(Math.max(...lines.value.map((l) => longest(l.size))))}.`;
});
const chosen = computed(() => cart.value?.delivery.find((d) => d.on));
/** How near the cart is to free delivery. Null when this way of delivery is never free. */
const near = computed(() => {
  const c = cart.value;
  if (!c?.count || c.large) return null;
  if (chosen.value?.free) return { part: 1, text: "You get free delivery." };
  return c.to_free === null ? null : { part: 1 - c.to_free / freeFrom, text: `Add ${money(c.to_free)} more for free delivery.` };
});

const ideas = shallowRef<Card[]>([]);
/** Things that people buy with the newest line, or best sellers for an empty cart. */
async function look() {
  if (!shop.value) return;
  const e = await engine();
  const last = lines.value[lines.value.length - 1];
  const found = last ? (await e.related(last.item)).together : await e.popular(null, null, 12);
  const inside = new Set(lines.value.map((l) => l.item));
  ideas.value = found.filter((c) => !inside.has(c.item));
}
const key = computed(() => (shop.value ? lines.value.map((l) => l.item).join() : null));
onMounted(() => { void look(); watch(key, () => void look()); });
</script>

<template>
  <div>
    <PageHead v-if="!shop" title="Cart" low />
    <PageHead v-else-if="!cart!.lines.length" stairs title="Your cart is empty" line="Browse the store, or enter the size of your space and see what fits.">
      <p class="start"><RouterLink class="btn" to="/search">Browse all products</RouterLink><RouterLink class="btn line" to="/fit">Check my space</RouterLink></p>
    </PageHead>
    <PageHead v-else :rod="largest(lines)" title="Your cart" low :line="line" :row="standing(lines)" :pair="standing(lines, 2, 1.7)" />

    <div class="wrap">
      <ul v-if="shop && (shop.notices.length || cart!.notices.length)" class="notes" role="status">
        <li v-for="n in new Set([...cart!.notices, ...shop.notices])" :key="n"><Icon name="info" :size="20" />{{ n }}</li>
      </ul>
      <div v-if="!shop" class="split" aria-busy="true"><ul><li v-for="n in 3" :key="n" class="blank"></li></ul><div class="blank side"></div></div>
      <div v-else-if="cart!.lines.length" class="split">
        <section aria-label="In your cart">
          <div class="tools">
            <h2>{{ plural(cart!.lines.length, "product") }}</h2>
            <button v-if="cart!.undo" type="button" class="link" :title="cart!.undo" @click="act({ type: 'undo' })">Undo</button>
            <button v-if="cart!.redo" type="button" class="link" :title="cart!.redo" @click="act({ type: 'redo' })">Redo</button>
            <button type="button" class="link" @click="act({ type: 'empty' }, 'Your cart is empty.', 'undo')">Empty cart</button>
          </div>
          <ul class="lines"><CartLine v-for="l in cart!.lines" :key="l.sku" :line="l" /></ul>
        </section>
        <aside class="side" aria-label="Order summary">
          <Sums :sums="cart!" :delivery="chosen?.name ?? 'Delivery'" />
          <RouterLink v-if="cart!.count" class="btn wide go" to="/checkout">Go to checkout</RouterLink>
          <p v-else class="wrong">Everything here is sold out. Remove it or save it for later.</p>
          <div v-if="near" class="near"><p><strong>{{ near.text }}</strong></p><GrowRod :part="near.part" :label="near.text" /></div>
          <DeliveryChoices :cart="cart!" />
          <PromoCode :cart="cart!" />
        </aside>
      </div>

      <section v-if="cart?.later.length" class="part" aria-labelledby="later">
        <h2 id="later">Saved for later</h2>
        <ul class="lines"><CartLine v-for="l in cart.later" :key="l.sku" :line="l" later /></ul>
      </section>
      <CardRow v-if="ideas.length" class="part" :title="lines.length ? 'Often bought together' : 'Best sellers'" :cards="ideas" />
      <CardRow v-if="shop?.recent.length" class="part" title="Recently viewed" :cards="shop.recent" />
    </div>
  </div>
</template>

<style scoped>
.start { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.25rem; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(20rem, 25rem); gap: 0 clamp(2rem, 5vw, 5rem); align-items: start; margin-top: 1.5rem; }
.tools { display: flex; align-items: baseline; gap: 1.25rem; margin-bottom: 1rem; }
h2 { font-size: var(--t-5); }
.tools h2 { margin-right: auto; }
.tools .link { font-size: var(--t-2); }
.lines { border-bottom: 1px solid var(--line); }
.side { position: sticky; top: 1.25rem; display: grid; gap: 1.125rem; padding: 1.25rem 1.375rem; background: var(--ground-2); border-radius: var(--r); }
.near { display: grid; gap: 0.5rem; }
.go { min-height: 3.5rem; font-size: var(--t-4); }
.part { margin-top: clamp(3rem, 6vw, 5rem); }
#later { margin-bottom: 1rem; }
.notes { display: grid; gap: 0.5rem; margin-top: 1.5rem; }
.notes li { display: flex; gap: 0.625rem; padding: 0.75rem 1rem; background: var(--wash-5); border-radius: var(--r); font-weight: 600; }
.blank { height: 8.5rem; margin-bottom: 1.5rem; background: var(--ground-2); border-radius: var(--r); }
.blank.side { height: 22rem; }
@media (max-width: 60rem) { .split { grid-template-columns: minmax(0, 1fr); } .side { position: static; margin-top: 2rem; margin-inline: calc(var(--side) * -1); padding: 1.5rem var(--side); border-radius: 0; } .tools { flex-wrap: wrap; } }
</style>
