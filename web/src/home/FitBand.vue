<script setup lang="ts">
// Type the size of a free space and see products stand in it, at one scale.
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import SpaceBand from "../parts/SpaceBand.vue";
import SpaceFields from "../parts/SpaceFields.vue";
import type { Card, Space } from "../engine/types";
import { plural } from "../shop/format";
import { hasSpace, onPrefs, space as kept } from "../shop/prefs";
import { readQuery } from "../shop/query";
import { engine } from "../shop/store";

const { first } = defineProps<{ first: { space: Space; total: number; cards: Card[] } }>();
const router = useRouter();
const space = ref<Space>({ ...first.space });
const total = ref(first.total);
const cards = ref(first.cards);
const to = computed(() => ({ path: "/fit", query: { fits: `${space.value.w ?? ""}x${space.value.d ?? ""}x${space.value.h ?? ""}` } }));

let turn = 0;
async function look() {
  const mine = ++turn;
  const query = readQuery({});
  query.filters.fits = { ...space.value };
  query.sort = "large-first";
  const found = await (await engine()).browse(query);
  if (mine !== turn) return;
  total.value = found.total;
  cards.value = found.cards;
}
watch(space, () => void look(), { deep: true });
onPrefs(() => { if (hasSpace()) space.value = { ...kept.value }; });
</script>

<template>
  <SpaceBand class="fit" :space="space" :cards="cards" aria-labelledby="fit">
    <h2 id="fit">Will it fit?</h2>
    <p>Measure the free space at home. We show only the things that go in, and draw them for you.</p>
    <form class="form" @submit.prevent="router.push(to)">
      <SpaceFields v-model="space" dark />
      <button class="btn" type="submit"><span aria-live="polite">{{ total ? `See ${plural(total, "product")} that ${total === 1 ? "fits" : "fit"}` : "Nothing fits. Try a larger space" }}</span></button>
    </form>
  </SpaceBand>
</template>

<style scoped>
.fit { margin-top: clamp(3rem, 7vw, 6rem); }
.form { display: grid; gap: 1.25rem; justify-items: start; }
</style>
