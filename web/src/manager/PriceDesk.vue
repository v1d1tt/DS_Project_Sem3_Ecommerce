<script setup lang="ts">
// Changes the price and the stock of one product, next to the card that shoppers see.
import { computed, ref, shallowRef, watch } from "vue";
import type { Card, Choice } from "../engine/types";
import type { ProductDetail } from "../shop/product";
import Photo from "../parts/Photo.vue";
import ProductCard from "../parts/ProductCard.vue";
import { money } from "../shop/format";
import { loadDetail } from "../shop/product";
import { act } from "../shop/say";
import { engine } from "../shop/store";
import { desk } from "./desk";

const card = shallowRef<Card | null>(null);
const choices = shallowRef<Choice[]>([]);
const sizes = shallowRef<ProductDetail["sizes"]>([]);
const price = ref("");
const was = ref("");
const text = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));
const cents = (typed: string) => { const n = Number(typed.trim().replace(/^\$/, "")); return typed.trim() && Number.isFinite(n) ? Math.round(n * 100) : null; };

async function open(item: number) {
  const e = await engine();
  const [next] = await e.cards([item]);
  if (!next) return;
  const fresh = next.item !== card.value?.item || next.price !== card.value.price || next.was !== card.value.was;
  if (next.sizes) sizes.value = (await loadDetail(next.slug)).sizes;
  card.value = next;
  choices.value = await e.choices(item);
  if (fresh) { price.value = text(next.price); was.value = text(next.was); }
}
watch(desk, (d) => { const item = card.value?.item ?? d?.top[0]?.card.item; if (item) void open(item); }, { immediate: true });

const looked = ref("");
const found = shallowRef<Card[]>([]);
watch(looked, async (t) => { found.value = t.trim().length < 2 ? [] : (await (await engine()).suggest(t, null)).cards.slice(0, 5); });
function take(item: number) { looked.value = ""; void open(item); }

const problem = computed(() => {
  const [now, old] = [cents(price.value), cents(was.value)];
  if (now === null || now <= 0) return "Type a price, for example 49.00";
  if (was.value.trim() && (old === null || old <= now)) return "The old price must be higher than the new one";
  return "";
});
const preview = computed(() => (card.value && !problem.value ? { ...card.value, price: cents(price.value)!, was: cents(was.value) } : card.value));
const same = computed(() => cents(price.value) === card.value?.price && cents(was.value) === (card.value?.was ?? null));
function save() {
  const c = card.value!;
  if (problem.value || same.value) return;
  void act({ type: "price", item: c.item, price: cents(price.value)!, was: cents(was.value) }, `${c.name} costs ${money(cents(price.value)!)} now.`, { type: "price", item: c.item, price: c.price, was: c.was });
}
const nameOf = (c: Choice) => [card.value?.colours.find((x) => x.id === c.colour)?.name, c.size && sizes.value.find((s) => s.id === c.size)?.name].filter(Boolean).join(", ");
function count(c: Choice, event: Event) {
  const box = event.target as HTMLInputElement;
  const n = Math.min(9999, Math.max(0, Math.round(Number(box.value)) || 0));
  box.value = String(n);
  if (n !== c.left) void act({ type: "stock", sku: c.sku, count: n }, `${card.value!.name}, ${nameOf(c)}: ${n} in stock.`, { type: "stock", sku: c.sku, count: c.left });
}
</script>

<template>
  <section class="prices" aria-labelledby="prices">
    <div class="form">
      <h2 id="prices">Price and stock of one product</h2>
      <div class="field find">
        <label for="find">Find a product</label>
        <input id="find" v-model="looked" class="input" type="search" autocomplete="off" placeholder="For example loafer or wall clock" />
        <ul v-if="found.length">
          <li v-for="c in found" :key="c.item"><button type="button" @click="take(c.item)"><Photo :photo="c.colours[c.colour]!.photo" alt="" sizes="40px" /><span>{{ c.name }}</span><span class="num soft">{{ money(c.price) }}</span></button></li>
        </ul>
        <p v-else-if="looked.trim().length > 1" class="hint">No product has this name.</p>
      </div>
      <template v-if="card">
        <h3>{{ card.name }}</h3>
        <form @submit.prevent="save">
          <div class="field"><label for="price">Price in dollars</label><input id="price" v-model="price" class="input num" inputmode="decimal" autocomplete="off" :aria-invalid="problem.startsWith('Type') || undefined" aria-describedby="price-problem" /></div>
          <div class="field"><label for="was">Old price, crossed out</label><input id="was" v-model="was" class="input num" inputmode="decimal" autocomplete="off" placeholder="None" :aria-invalid="problem.startsWith('The old') || undefined" aria-describedby="price-problem" /></div>
          <button type="submit" class="btn" :disabled="Boolean(problem) || same">Save the price</button>
          <p id="price-problem" class="wrong" role="status">{{ problem }}</p>
        </form>
        <p v-if="card.price_from" class="hint">This is the price of the smallest size. The other sizes move by the same amount.</p>
        <table>
          <caption>In stock</caption>
          <tbody><tr v-for="c in choices" :key="c.sku"><th scope="row"><label :for="`n-${c.sku}`">{{ nameOf(c) }}</label></th><td><input :id="`n-${c.sku}`" class="input num" type="number" min="0" max="9999" :value="c.left" @change="count(c, $event)" /></td></tr></tbody>
        </table>
      </template>
    </div>
    <div v-if="preview" class="shown">
      <p class="label">What shoppers see</p>
      <ProductCard :key="preview.item" :card="preview" sizes="320px" />
    </div>
  </section>
</template>

<style scoped>
.prices { display: grid; grid-template-columns: minmax(0, 1fr) minmax(14rem, 20rem); gap: 2rem clamp(2rem, 8vw, 8rem); align-items: start; }
.form { max-width: 40rem; }
.find { position: relative; margin-top: 1.25rem; }
.find ul { position: absolute; z-index: 5; inset: 100% 0 auto; background: #fff; border: 2px solid var(--ink); border-top: 0; border-radius: 0 0 var(--r) var(--r); }
.find button { display: grid; grid-template-columns: 2.5rem 1fr auto; gap: 1rem; align-items: center; width: 100%; padding: 0.5rem 0.75rem; font-weight: 650; }
.find button:hover, .find button:focus-visible { background: var(--ground-2); }
.find img { width: 2.5rem; height: 2.5rem; object-fit: contain; }
h3 { margin: 2rem 0 0.875rem; font-size: var(--t-5); }
form { display: grid; grid-template-columns: 1fr 1fr auto; gap: 0.75rem 1rem; align-items: end; }
form .wrong { grid-column: 1 / -1; min-height: 1.375rem; }
table { width: 100%; margin-top: 1rem; }
caption { text-align: left; font-weight: 650; font-size: var(--t-2); padding-bottom: 0.375rem; }
th, td { padding: 0.3125rem 0; border-top: 1px solid var(--line); text-align: left; font-weight: 400; }
td { width: 7rem; }
td .input { min-height: var(--tap); padding-block: 0.25rem; }
.shown .label { margin-bottom: 0.75rem; }
@media (max-width: 52rem) { .prices { grid-template-columns: minmax(0, 1fr); } .shown { max-width: 18rem; } }
@media (max-width: 34rem) { form { grid-template-columns: 1fr 1fr; } form .btn { grid-column: 1 / -1; grid-row: 3; } }
</style>
