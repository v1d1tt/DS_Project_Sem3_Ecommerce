<script setup lang="ts">
// Things the visitor saved with the heart, as a grid or all at one scale.
import { computed, ref } from "vue";
import CardRow from "../parts/CardRow.vue";
import Icon from "../parts/Icon.vue";
import PageHead from "../parts/PageHead.vue";
import ProductCard from "../parts/ProductCard.vue";
import ScaleView from "../list/ScaleView.vue";
import { plural } from "../shop/format";
import { floor, placed } from "../shop/shelf";
import { shop } from "../shop/store";

const cards = computed(() => shop.value?.saved ?? []);
const things = computed(() => cards.value.map(placed));
const rod = computed(() => Math.max(1, ...cards.value.map((c) => c.size_class)));
const scaled = ref(false);
</script>

<template>
  <div>
    <PageHead v-if="shop && !cards.length" :rod="2" title="Nothing saved yet" line="Press the heart on a product, and it waits for you here.">
      <p class="start"><RouterLink class="btn" to="/search">Browse all products</RouterLink></p>
    </PageHead>
    <PageHead v-else :rod="rod" title="Saved" low :line="cards.length ? `${plural(cards.length, 'thing')}. This browser keeps the list.` : undefined" :row="floor(things, 5, 4.4)" :pair="floor(things, 2, 1.7)" />
    <div class="wrap">
      <template v-if="cards.length">
        <div class="views" role="group" aria-label="View">
          <button type="button" :aria-pressed="!scaled" @click="scaled = false">Grid</button>
          <button type="button" :aria-pressed="scaled" @click="scaled = true"><Icon name="ruler" :size="20" />True scale</button>
        </div>
        <ScaleView v-if="scaled" :cards="cards" />
        <ul v-else class="cards"><li v-for="c in cards" :key="c.item"><ProductCard :card="c" :level="2" /></li></ul>
      </template>
      <CardRow v-if="shop?.recent.length" class="recent" title="You looked at" :cards="shop.recent" />
    </div>
  </div>
</template>

<style scoped>
.start { margin-top: 1.25rem; }
.views { display: inline-flex; margin: 1.75rem 0 1.25rem; border: 2px solid var(--ink); border-radius: var(--r); }
.views button { display: flex; align-items: center; gap: 0.375rem; min-height: var(--tap); padding: 0.25rem 0.875rem; font-weight: 700; font-size: var(--t-2); }
.views [aria-pressed="true"] { background: var(--ink); color: #fff; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(15rem, 44%), 1fr)); gap: 2.25rem 1.25rem; }
.recent { margin-top: clamp(3rem, 6vw, 5rem); }
@media (max-width: 40rem) { .cards { gap: 1.75rem 0.75rem; } }
</style>
