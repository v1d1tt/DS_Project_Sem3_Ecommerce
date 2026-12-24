<script setup lang="ts">
// Things the visitor saved with the heart, as a grid or all at one scale.
import { computed } from "vue";
import CardRow from "../parts/CardRow.vue";
import PageHead from "../parts/PageHead.vue";
import ProductCard from "../parts/ProductCard.vue";
import ScaleView from "../list/ScaleView.vue";
import ViewSwitch from "../list/ViewSwitch.vue";
import { length, longest, plural } from "../shop/format";
import { listView } from "../shop/prefs";
import { floor, placed } from "../shop/shelf";
import { shop } from "../shop/store";

const cards = computed(() => shop.value?.saved ?? []);
const things = computed(() => cards.value.map(placed));
const rod = computed(() => (cards.value.length ? Math.max(...cards.value.map((c) => c.size_class)) : undefined));
const scaled = computed(() => listView.value === "scale");
</script>

<template>
  <div>
    <PageHead v-if="shop && !cards.length" stairs title="Nothing saved yet" line="Press the heart on a product to keep it here.">
      <p class="start"><RouterLink class="btn" to="/search">Browse all products</RouterLink></p>
    </PageHead>
    <PageHead v-else :rod="rod" title="Saved" low :line="cards.length ? `${plural(cards.length, 'item')}, saved in this browser. The longest side is ${length(Math.max(...cards.map((c) => longest(c.size))))}.` : undefined" :row="floor(things, 5, 4.4)" :pair="floor(things, 2, 1.7)" />
    <div class="wrap">
      <template v-if="cards.length">
        <ViewSwitch class="views" :scaled="scaled" @pick="(on) => (listView = on ? 'scale' : 'photos')" />
        <ScaleView v-if="scaled" :cards="cards" />
        <ul v-else class="cards"><li v-for="c in cards" :key="c.item"><ProductCard :card="c" :level="2" /></li></ul>
      </template>
      <CardRow v-if="shop?.recent.length" class="recent" title="Recently viewed" :cards="shop.recent" />
    </div>
  </div>
</template>

<style scoped>
.start { margin-top: 1.25rem; }
.views { margin: 1.75rem 0 1.25rem; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(15rem, 44%), 1fr)); gap: 2.25rem 1.25rem; }
.recent { margin-top: clamp(3rem, 6vw, 5rem); }
@media (max-width: 40rem) { .cards { gap: 1.75rem 0.75rem; } }
</style>
