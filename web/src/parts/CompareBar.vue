<script setup lang="ts">
// What the shopper wants to compare. It stays at the lower edge until the comparison opens.
import { computed } from "vue";
import { useRoute } from "vue-router";
import Icon from "./Icon.vue";
import Photo from "./Photo.vue";
import { plural } from "../shop/format";
import { act } from "../shop/say";
import { shop } from "../shop/store";

const route = useRoute();
const cards = computed(() => shop.value?.compare ?? []);
const shown = computed(() => cards.value.length > 0 && ["department", "category", "search", "deals", "new", "product", "saved"].includes(String(route.name)));
</script>

<template>
  <Transition name="bar">
    <section v-if="shown" class="compare no-print" aria-label="Products to compare">
      <div class="wrap">
        <ul>
          <li v-for="c in cards" :key="c.item" :class="`rod-${c.size_class}`">
            <Photo :photo="c.colours[c.colour]!.photo" :alt="c.name" sizes="48px" />
            <button type="button" :aria-label="`Remove ${c.name} from the comparison`" @click="act({ type: 'compare', item: c.item, on: false })"><Icon name="close" :size="14" /></button>
          </li>
        </ul>
        <p>{{ cards.length === 1 ? "Pick one more to compare" : `${plural(cards.length, "product")} next to each other` }}</p>
        <button type="button" class="link" @click="act({ type: 'no-compare' })">Clear</button>
        <RouterLink v-if="cards.length > 1" to="/compare" class="btn slim">Compare</RouterLink>
      </div>
    </section>
  </Transition>
</template>

<style scoped>
.compare { position: sticky; bottom: 0; z-index: 30; background: #fff; border-top: 2px solid var(--ink); }
.wrap { display: flex; align-items: center; gap: 0.5rem 1.25rem; min-height: 4.25rem; padding-block: 0.5rem; }
ul { display: flex; gap: 0.625rem; }
li { position: relative; width: 3.25rem; height: 3.25rem; padding: 0.25rem; background: var(--wash); border-radius: var(--r); }
li img { width: 100%; height: 100%; object-fit: contain; object-position: 50% 100%; }
li button { position: absolute; right: -0.5rem; top: -0.5rem; width: 1.5rem; height: 1.5rem; display: grid; place-items: center; background: var(--ink); color: #fff; border-radius: var(--r); }
p { margin-right: auto; font-weight: 650; }
.bar-enter-active, .bar-leave-active { transition: transform var(--move) var(--out); }
.bar-enter-from, .bar-leave-to { transform: translateY(100%); }
@media (max-width: 40rem) { p { font-size: var(--t-2); line-height: 1.25; } }
</style>
