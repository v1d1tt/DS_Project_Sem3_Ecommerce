<script setup lang="ts">
// Nothing fits all limits. Say which limit is in the way, and show what comes close.
import type { Edit } from "./chips";
import ProductCard from "../parts/ProductCard.vue";
import type { ListingPage } from "../router";
import { departments } from "../shop/catalogue";
import { plural } from "../shop/format";

const { page } = defineProps<{ page: ListingPage }>();
const emit = defineEmits<{ edit: [edit: Edit] }>();
</script>

<template>
  <div class="none">
    <h2>Nothing matches all of that</h2>
    <template v-if="page.listing.rescue.length">
      <p>Leave out one thing:</p>
      <ul class="ways">
        <li v-for="r in page.listing.rescue" :key="r.drop">
          <button type="button" class="btn line" @click="emit('edit', (q) => Object.assign(q, r.query))">{{ r.label }} <span class="num">{{ plural(r.total, "product") }}</span></button>
        </li>
      </ul>
    </template>
    <template v-else>
      <p>Check the spelling, or try one plain word such as lamp or rug. You can also start in a department:</p>
      <ul class="ways"><li v-for="d in departments" :key="d.id"><RouterLink :to="`/d/${d.id}`" class="link">{{ d.name }}</RouterLink></li></ul>
    </template>
    <template v-if="page.listing.near.length">
      <h3>These come close</h3>
      <ul class="near"><li v-for="c in page.listing.near" :key="c.item"><ProductCard :card="c" :level="3" /></li></ul>
    </template>
  </div>
</template>

<style scoped>
.none { display: grid; gap: 1rem; justify-items: start; padding-block: 1rem; }
.ways { display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem; }
.ways .num { font-weight: 400; }
h3 { margin-top: 1.5rem; font-size: var(--t-5); }
.near { width: 100%; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(46%, 13.75rem), 1fr)); gap: 2.25rem 1.25rem; }
</style>
