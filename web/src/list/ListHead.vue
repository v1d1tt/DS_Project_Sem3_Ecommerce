<script setup lang="ts">
// The head of a list. Its colour is the size class of the thing that stands for the list, as everywhere in the shop.
import { computed } from "vue";
import { floor } from "./shelf";
import Crumbs from "../parts/Crumbs.vue";
import Photo from "../parts/Photo.vue";
import Standing from "../parts/Standing.vue";
import type { ListingPage } from "../router";
import { category, department } from "../shop/catalogue";

const { page, name } = defineProps<{ page: ListingPage; name: string }>();
const d = computed(() => (page.place.department ? department(page.place.department) : undefined));
const c = computed(() => (page.place.category ? category(page.place.category)?.category : undefined));
const cards = computed(() => (page.listing.cards.length ? page.listing.cards : page.listing.near));
const row = computed(() => (d.value && !c.value ? d.value.row : floor(cards.value, 5, 4.4)));
/** Phones have room for two things. */
const pair = computed(() => floor(cards.value, 2, 1.7));
const rod = computed(() => d.value?.rod ?? Math.max(1, ...cards.value.filter((x) => row.value.items.some((i) => i.src === x.colours[x.colour]!.photo.src)).map((x) => x.size_class)));
const title = computed(() => c.value?.name ?? d.value?.name ?? (name === "deals" ? "Deals" : name === "new" ? "New in" : page.query.text || "All products"));
const line = computed(() => {
  if (c.value) return "";
  if (d.value) return d.value.line;
  if (name === "deals") return "Every product with a lower price today.";
  if (name === "new") return "The newest things in the shop, latest first.";
  return "";
});
const trail = computed(() => (c.value && d.value ? [{ name: d.value.name, to: `/d/${d.value.id}` }] : []));
</script>

<template>
  <header class="head" :class="[`rod-${rod}`, { low: !d || c }]">
    <div class="wrap">
      <div class="text">
        <Crumbs v-if="d" :trail="trail" :here="title" />
        <h1>{{ title }}</h1>
        <p v-if="line" class="line">{{ line }}</p>
      </div>
      <Standing v-if="row.items.length" class="goods all" :row="row" />
      <Standing v-if="pair.items.length" class="goods pair" :row="pair" />
    </div>
  </header>

  <nav v-if="d" class="wrap kinds" :class="{ small: c }" :aria-label="`Kinds of ${d.name.toLowerCase()}`">
    <ul>
      <li v-for="k in d.categories" :key="k.id">
        <RouterLink :to="c?.id === k.id ? `/d/${d.id}` : `/d/${d.id}/${k.id}`" :class="[`rod-${d.rod}`, { on: c?.id === k.id }]" :aria-current="c?.id === k.id ? 'page' : undefined">
          <span class="pic"><Photo v-if="k.photo" :photo="k.photo" alt="" sizes="(max-width: 40rem) 88px, 132px" /></span>
          <span class="name">{{ k.name }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.head { background: var(--rod); color: var(--on); }
.wrap { display: flex; justify-content: space-between; gap: 2rem; }
.head .wrap { min-height: clamp(11rem, 19vw, 17.5rem); }
.low .wrap { min-height: clamp(8.5rem, 13vw, 12rem); }
.text { align-self: center; padding-block: 1.25rem; min-width: 0; }
.head :deep(.crumbs ol) { color: inherit; }
.head :deep(.crumbs a:hover) { color: inherit; }
.head :deep(.crumbs li + li::before) { border-color: currentcolor; opacity: 0.7; }
h1 { font-size: clamp(2.125rem, 1.2rem + 3.6vw, 4.25rem); font-weight: 800; letter-spacing: -0.03em; line-height: 0.98; overflow-wrap: anywhere; }
.low h1 { font-size: clamp(2rem, 1.3rem + 2.6vw, 3.375rem); }
.line { margin-top: 0.75rem; max-width: 27rem; font-size: var(--t-4); }
.goods { flex: 0 1 52%; min-width: 0; align-self: flex-end; height: clamp(9rem, 17vw, 15.75rem); }
.low .goods { height: clamp(7rem, 11vw, 10.25rem); }
.pair { display: none; }
.kinds { display: block; margin-top: 1.25rem; }
.kinds ul { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(6.5rem, 1fr); gap: 0.75rem; overflow-x: auto; scrollbar-width: none; margin-inline: calc(var(--side) * -1); padding: 4px var(--side); }
.kinds a { display: grid; gap: 0.375rem; text-decoration: none; font-weight: 650; font-size: var(--t-2); line-height: 1.25; border-radius: var(--r); }
.pic { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); height: 5.75rem; padding: 0.625rem; background: var(--wash); border-radius: var(--r); border-bottom: 5px solid transparent; }
.pic img { width: 100%; height: 100%; object-fit: contain; object-position: 50% 100%; transition: transform var(--move) var(--out); }
.kinds a:hover img { transform: scale(1.06); }
.kinds a:hover .name { text-decoration: underline; }
.on .pic { border-color: var(--rod); }
.on .name { font-weight: 800; }
.kinds.small .pic { height: 4.25rem; padding: 0.375rem; }
@media (max-width: 48rem) {
  .head .wrap { gap: 0.75rem; min-height: 9.5rem; }
  .low .wrap { min-height: 7rem; }
  .line { font-size: var(--t-3); }
  .text { flex: 1; }
  .goods { flex: 0 0 38%; height: 7rem; }
  .low .goods { height: 5.25rem; }
  .all { display: none; }
  .pair { display: block; }
  .kinds ul { grid-auto-columns: 5.75rem; gap: 0.625rem; }
  .pic { height: 4.75rem; }
}
</style>
