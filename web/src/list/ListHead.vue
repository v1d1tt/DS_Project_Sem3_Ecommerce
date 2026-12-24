<script setup lang="ts">
// The head of a list. Its colour is the size class of the thing that stands for the list, as everywhere in the shop.
import { computed } from "vue";
import { floor, placed } from "../shop/shelf";
import Crumbs from "../parts/Crumbs.vue";
import PageHead from "../parts/PageHead.vue";
import Photo from "../parts/Photo.vue";
import type { ListingPage } from "../router";
import { category, department } from "../shop/catalogue";

const { page, name } = defineProps<{ page: ListingPage; name: string }>();
const d = computed(() => (page.place.department ? department(page.place.department) : undefined));
const c = computed(() => (page.place.category ? category(page.place.category)?.category : undefined));
const cards = computed(() => (page.listing.cards.length ? page.listing.cards : page.listing.near));
const things = computed(() => cards.value.slice(0, 16).map(placed));
const row = computed(() => (d.value && !c.value ? d.value.row : floor(things.value, 5, 4.4)));
/** Phones have room for two things. */
const pair = computed(() => floor(things.value, 2, 1.7));
const rod = computed(() => d.value?.rod ?? Math.max(1, ...cards.value.filter((x) => row.value.items.some((i) => i.src === x.colours[x.colour]!.photo.src)).map((x) => x.size_class)));
const title = computed(() => c.value?.name ?? d.value?.name ?? (name === "deals" ? "Deals" : name === "new" ? "New in" : page.query.text || "All products"));
const line = computed(() => {
  if (c.value) return "";
  if (d.value) return d.value.line;
  if (name === "deals") return "Every product with a lower price today.";
  if (name === "new") return "The newest products in the store, latest first.";
  return "";
});
const trail = computed(() => (c.value && d.value ? [{ name: d.value.name, to: `/d/${d.value.id}` }] : []));
</script>

<template>
  <PageHead :data-asks="d ? undefined : ''" :rod="rod" :title="title" :line="line" :low="!d || Boolean(c)" :row="row" :pair="pair">
    <template v-if="d" #before><Crumbs :trail="trail" :here="title" /></template>
  </PageHead>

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
.kinds { display: block; margin-top: 1.25rem; }
.kinds ul { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(6.5rem, 11rem); gap: 0.75rem; overflow-x: auto; scrollbar-width: none; margin-inline: calc(var(--side) * -1); padding: 4px var(--side); }
.kinds a { display: grid; gap: 0.375rem; text-decoration: none; font-weight: 650; font-size: var(--t-2); line-height: 1.25; border-radius: var(--r); }
.pic { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); height: 5.75rem; padding: 0.625rem; background: var(--wash); border-radius: var(--r); border-bottom: 5px solid transparent; }
.pic img { width: 100%; height: 100%; object-fit: contain; object-position: 50% 100%; transition: transform var(--move) var(--out); }
.kinds a:hover img { transform: scale(1.06); }
.kinds a:hover .name { text-decoration: underline; }
.on .pic { border-color: var(--rod); }
.on .name { font-weight: 800; }
.kinds.small .pic { height: 4.25rem; padding: 0.375rem; }
@media (max-width: 48rem) { .kinds ul { grid-auto-columns: 5.75rem; gap: 0.625rem; } .pic { height: 4.75rem; } }
</style>
