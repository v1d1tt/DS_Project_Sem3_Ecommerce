<script setup lang="ts">
// The page for a wrong address. It shows a rod of 404 mm and things of about that width.
import PageHead from "../parts/PageHead.vue";
import ProductCard from "../parts/ProductCard.vue";
import type { MissingPage } from "../router";
import { length } from "../shop/format";
import { usePage } from "../shop/page";
import { floor, placed } from "../shop/shelf";

const page = usePage<MissingPage>();
const things = page.value.cards.map(placed);
</script>

<template>
  <div>
    <PageHead :rod="5" title="This page is not here" line="The address has a mistake in it, or the page has moved. Search above, or go on from here." :row="floor(things, 4, 3.4)" :pair="floor(things, 2, 1.7)">
      <p class="do"><RouterLink class="btn" to="/">Go to the home page</RouterLink><RouterLink class="btn line" to="/search">Browse all products</RouterLink></p>
    </PageHead>
    <div class="wrap">
      <h2>404 is also a length</h2>
      <p>These are about 404 mm wide, which is {{ length(404) }}, and they exist.</p>
      <ul class="cards"><li v-for="c in page.cards" :key="c.item"><ProductCard :card="c" /></li></ul>
    </div>
  </div>
</template>

<style scoped>
.do { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.25rem; }
h2 { margin: 2.5rem 0 0.25rem; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(15rem, 44%), 1fr)); gap: 2.25rem 1.25rem; margin-top: 1.5rem; }
</style>
