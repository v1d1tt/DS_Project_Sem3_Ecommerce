<script setup lang="ts">
// Choose a colour and a size, see if it is there and when it comes, put it in the cart.
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { arrival, deliveryOf, fitIn, ratingsOf, SIDE_NAMES } from "./facts";
import CompareButton from "../parts/CompareButton.vue";
import Icon from "../parts/Icon.vue";
import Photo from "../parts/Photo.vue";
import Price from "../parts/Price.vue";
import Qty from "../parts/Qty.vue";
import SaveButton from "../parts/SaveButton.vue";
import SizeRod from "../parts/SizeRod.vue";
import SpaceFields from "../parts/SpaceFields.vue";
import Stars from "../parts/Stars.vue";
import type { Card, Choice } from "../engine/types";
import { classOf, store } from "../shop/catalogue";
import { classText, dayText, length, longest, money, plural, sizeText } from "../shop/format";
import { space } from "../shop/prefs";
import type { ProductDetail } from "../shop/product";
import { act } from "../shop/say";
import { shop } from "../shop/store";

const { card, detail, colour, size, choices } = defineProps<{ card: Card; detail: ProductDetail; colour: number; size: string | null; choices: Choice[] | null }>();
const emit = defineEmits<{ colour: [id: string]; size: [id: string] }>();

const shade = computed(() => card.colours[colour]!);
/** Small sizes first. Shoe sizes are in order already. */
const sizes = computed(() => (detail.scale ? detail.sizes : [...detail.sizes].sort((a, b) => a.price - b.price || longest(a) - longest(b))));
const own = computed(() => detail.sizes.find((s) => s.id === size) ?? null);
const chosen = computed(() => choices?.find((c) => c.colour === shade.value.id && c.size === size) ?? null);
const leftOf = (id: string) => choices?.find((c) => c.colour === shade.value.id && c.size === id)?.left ?? 1;
/** The stock right now. Until it is here, the stock from the time when the page was made. */
function gone(c: Card["colours"][number]): boolean {
  const own = choices?.filter((x) => x.colour === c.id);
  return own?.length ? own.every((x) => x.left === 0) : c.stock === "out";
}
const price = computed(() => chosen.value?.price ?? own.value?.price ?? card.price);
const was = computed(() => (chosen.value ? chosen.value.was : own.value && card.price_from ? null : card.was));
const real = computed(() => own.value ?? detail.size);
const ratings = computed(() => ratingsOf(detail.ratings, shop.value?.reviews.find((r) => r.item === card.item)?.stars));

const stock = computed(() => {
  if (detail.sizes.length && !size) return { tone: "", text: "Choose a size to see if we have it." };
  const left = chosen.value?.left;
  const level = left === undefined ? shade.value.stock : left === 0 ? "out" : left <= store.lowStock ? "low" : "in";
  if (level === "out") return { tone: "bad", text: `Sold out in ${[shade.value.name.toLowerCase(), own.value?.name].filter(Boolean).join(", ")}` };
  return level === "low" ? { tone: "low", text: left ? `Only ${left} left` : "Only a few left" } : { tone: "good", text: "In stock" };
});
const max = computed(() => Math.min(store.maxPerLine, chosen.value?.left ?? store.maxPerLine));
const asked = ref(1);
/** Another colour or size can have less left than the shopper asked for. */
const qty = computed(() => Math.max(1, Math.min(asked.value, max.value)));

// The date needs the visitor's clock, so the ready-made page gives the number of days.
const now = ref<number | null>(null);
onMounted(() => { now.value = Date.now(); });
const delivery = computed(() => {
  const { option, free } = deliveryOf(real.value, price.value * qty.value);
  const cost = free ? "Free delivery" : `${money(option.price)} delivery`;
  const when = now.value === null ? `in ${option.days[0]} to ${option.days[1]} working days` : arrival(now.value, option.days).map(dayText).join(" to ");
  return { cost, when, hint: free || option.freeFrom === null ? "" : `Free from ${money(option.freeFrom).replace(".00", "")}.` };
});

const missing = ref(false);
const group = useTemplateRef<HTMLElement>("sizegroup");
async function add() {
  if (detail.sizes.length && !size) {
    missing.value = true;
    group.value?.querySelector<HTMLElement>("input")?.focus();
    return;
  }
  const sku = [card.item, shade.value.id, size].filter(Boolean).join("-");
  await act({ type: "add", sku, qty: qty.value }, `${card.name} is in your cart.`, "undo");
}
const inCart = computed(() => shop.value?.cart.lines.filter((l) => l.item === card.item).reduce((n, l) => n + l.qty, 0) ?? 0);
const pickSize = (id: string) => { missing.value = false; emit("size", id); };

const fit = computed(() => fitIn(real.value, space.value, detail.turns));
/** Opens when there is an answer, and stays open while the visitor changes the numbers. */
const checking = ref(false);
watch(fit, (f) => { if (f) checking.value = true; }, { immediate: true });
const fitText = computed(() => {
  const f = fit.value;
  if (!f) return "";
  const side = SIDE_NAMES[f.side].toLowerCase();
  return f.fits ? `It fits${f.turned ? " when you turn it" : ""}. ${f.mm < 10 ? "There is no room" : `You have ${length(f.mm)}`} to spare in the ${side}.` : `It does not fit. It is ${f.mm > -10 ? `less than ${length(10)}` : length(-f.mm)} too long for the ${side}.`;
});
const say = computed(() => {
  const seen = detail.reviews.filter((r) => r.fit === "expected").length;
  return detail.scale ? `${seen} of ${detail.reviews.length} reviewers say the size is right.` : "";
});
const out = computed(() => stock.value.tone === "bad");
defineExpose({ add, price, was, out });
</script>

<template>
  <div class="buy">
    <div class="top">
      <RouterLink class="maker tap" :to="{ path: '/search', query: { maker: card.maker } }">{{ card.maker }}</RouterLink>
      <h1>{{ card.name }}</h1>
      <a v-if="ratings.all" href="#reviews" class="stars tap"><Stars :rating="ratings.average" /><span class="num">{{ ratings.average.toFixed(1) }} from {{ plural(ratings.all, "rating") }}</span></a>
      <SizeRod class="rod" :rod="classOf(longest(real))" :mm="longest(real)" :title="classText(classOf(longest(real)))" />
      <p class="num measures">{{ sizeText(real) }}</p>
      <Price big :price="price" :was="was" :from="card.price_from && !size" />
    </div>

    <fieldset v-if="card.colours.length > 1" class="group">
      <legend><span class="label">Colour</span> {{ shade.name }}</legend>
      <div class="colours">
        <label v-for="(c, i) in card.colours" :key="c.id" :class="{ on: i === colour, gone: gone(c) }" :title="c.name">
          <input class="hide" type="radio" name="colour" :value="c.id" :checked="i === colour" @change="emit('colour', c.id)" />
          <Photo :photo="c.photo" alt="" sizes="64px" /><span class="hide">{{ c.name }}{{ gone(c) ? ", sold out" : "" }}</span>
        </label>
      </div>
    </fieldset>

    <fieldset v-if="sizes.length" ref="sizegroup" class="group" :aria-describedby="missing ? 'size-missing' : undefined">
      <legend><span class="label">{{ detail.scale ? "EU size" : "Size" }}</span> {{ own?.name ?? "" }}<RouterLink v-if="detail.scale" to="/help#shoe-sizes" class="link small">Size table</RouterLink></legend>
      <div :class="detail.scale ? 'shoes' : 'sizes'">
        <label v-for="s in sizes" :key="s.id" :class="{ on: s.id === size, gone: leftOf(s.id) === 0 }">
          <input class="hide" type="radio" name="size" :value="s.id" :checked="s.id === size" @change="pickSize(s.id)" />
          <template v-if="detail.scale">{{ s.name }}</template>
          <template v-else><strong>{{ s.name }}</strong><span class="num">{{ sizeText(s) }}</span><span class="num cost">{{ money(s.price) }}</span></template>
          <span v-if="leftOf(s.id) === 0" class="hide">, sold out</span>
        </label>
      </div>
      <p v-if="say" class="hint">{{ say }}</p>
      <p v-if="missing" id="size-missing" class="wrong" role="alert">Choose a size first.</p>
    </fieldset>

    <p class="stock" :class="stock.tone" aria-live="polite"><Icon :name="stock.tone === 'bad' ? 'close' : stock.tone ? 'check' : 'info'" :size="20" />{{ stock.text }}</p>

    <div class="add">
      <Qty :value="qty" :max="max" label="How many" @change="(n) => (asked = n)" />
      <button id="add" type="button" class="btn" :disabled="out" @click="add">{{ out ? "Sold out" : "Add to cart" }}</button>
    </div>
    <p v-if="inCart" class="incart">{{ inCart }} in your cart. <RouterLink to="/cart" class="link">Go to cart</RouterLink></p>
    <div class="more"><SaveButton text :item="card.item" :name="card.name" /><CompareButton text :item="card.item" :name="card.name" /></div>

    <ul class="facts">
      <li><Icon name="truck" /><p><strong>{{ delivery.cost }}</strong>, {{ delivery.when }}. {{ delivery.hint }}</p></li>
      <li><Icon name="back" /><p><strong>{{ store.returnsDays }} days</strong> to send it back. <RouterLink to="/help#returns" class="link">How returns work</RouterLink></p></li>
      <li>
        <Icon name="ruler" />
        <details :open="checking">
          <summary><strong>Will it fit?</strong> <span v-if="!fit" class="link">Type the size of your space</span></summary>
          <SpaceFields v-model="space" />
          <p v-if="fit" class="fit" :class="{ no: !fit.fits }" aria-live="polite"><Icon :name="fit.fits ? 'check' : 'close'" :size="20" />{{ fitText }}</p>
        </details>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.buy { display: grid; gap: 1.375rem; align-content: start; }
.top { display: grid; justify-items: start; gap: 0.375rem; }
.maker { font-weight: 650; text-underline-offset: 0.2em; min-height: 1.5rem; }
h1 { font-size: clamp(1.75rem, 1.35rem + 1.5vw, 2.5rem); font-weight: 800; letter-spacing: -0.02em; line-height: 1.04; }
.stars { display: inline-flex; align-items: center; gap: 0.625rem; min-height: 1.75rem; font-size: var(--t-2); }
.rod { width: 100%; margin-top: 0.5rem; }
.rod :deep(.bar) { height: 0.75rem; }
.rod :deep(.text) { font-size: var(--t-3); }
.measures { color: var(--soft); }
.top > .price { margin-top: 0.5rem; }
/* On a phone the price is on the first screen, right under the name. */
@media (max-width: 40rem) { .top > .rod, .top > .measures { order: 1; } .top > .price { margin-top: 0.25rem; } }
legend { padding: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 0.625rem; width: 100%; margin-bottom: 0.625rem; }
legend .link { margin-left: auto; }
.colours { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.colours label { position: relative; width: 4.25rem; height: 4.25rem; padding: 0.375rem; background: var(--ground-2); border-radius: var(--r); cursor: pointer; box-shadow: inset 0 0 0 2px transparent; transition: box-shadow var(--quick); }
.colours img { width: 100%; height: 100%; object-fit: contain; }
.colours label:hover { box-shadow: inset 0 0 0 2px var(--line-2); }
.group .on, .group .on:hover { box-shadow: inset 0 0 0 3px var(--ink); }
label:has(:focus-visible) { outline: 3px solid var(--ink); outline-offset: 2px; }
.gone { color: var(--soft); }
.gone::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to top right, transparent calc(50% - 1px), var(--soft) 50%, transparent calc(50% + 1px)); pointer-events: none; }
.shoes { display: grid; grid-template-columns: repeat(auto-fit, minmax(2.875rem, 1fr)); gap: 0.5rem; }
.shoes label, .sizes label { position: relative; display: grid; border-radius: var(--r); box-shadow: inset 0 0 0 2px var(--line-2); cursor: pointer; transition: box-shadow var(--quick); }
.shoes label { place-items: center; min-height: 3rem; font-weight: 700; }
.shoes label:hover, .sizes label:hover { box-shadow: inset 0 0 0 2px var(--ink); }
.sizes { display: grid; gap: 0.5rem; }
.sizes label { grid-template-columns: 1fr auto; padding: 0.625rem 0.875rem; font-size: var(--t-2); }
.sizes strong { font-size: var(--t-3); }
.sizes .cost { grid-column: 2; grid-row: 1; font-weight: 700; font-size: var(--t-3); }
.hint { margin-top: 0.5rem; }
.wrong { margin-top: 0.5rem; }
.stock { display: flex; align-items: center; gap: 0.5rem; font-weight: 700; }
.good { color: var(--good); }
.low, .bad { color: var(--bad); }
.add { display: grid; grid-template-columns: auto 1fr; gap: 0.75rem; }
.add .btn { min-height: 3.25rem; font-size: var(--t-4); }
.add :deep(.qty) { height: 3.25rem; }
.incart { margin-top: -0.5rem; font-weight: 650; }
.more { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-top: -0.5rem; }
.more > * { justify-content: center; min-height: 2.75rem; border-color: var(--line-2); }
.more > *:hover { border-color: var(--ink); }
.facts { display: grid; border-top: 1px solid var(--line); }
.facts li { display: grid; grid-template-columns: 1.5rem 1fr; gap: 0.875rem; padding: 0.875rem 0; border-bottom: 1px solid var(--line); }
summary { list-style: none; }
summary::-webkit-details-marker { display: none; }
details :deep(.space) { margin-top: 0.625rem; }
.fit { display: flex; gap: 0.5rem; margin-top: 0.625rem; font-weight: 650; color: var(--good); }
.fit.no { color: var(--bad); }
.fit .icon { flex: none; margin-top: 0.125rem; }
</style>
