<script setup lang="ts">
// Type the size of a free space and see products stand in it, at one scale.
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import SpaceDrawing from "../parts/SpaceDrawing.vue";
import SpaceFields from "../parts/SpaceFields.vue";
import type { Card, Space } from "../engine/types";
import { plural } from "../shop/format";
import { hasSpace, space as kept } from "../shop/prefs";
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
  query.filters.fits = space.value;
  query.sort = "large-first";
  const found = await (await engine()).browse(query);
  if (mine !== turn) return;
  total.value = found.total;
  cards.value = found.cards;
}
watch(space, () => void look(), { deep: true });
onMounted(() => { if (hasSpace()) space.value = { ...kept.value }; });
</script>

<template>
  <section class="fit rod-6 on-dark" aria-labelledby="fit">
    <div class="wrap">
      <form class="ask" @submit.prevent="router.push(to)">
        <h2 id="fit">Will it fit?</h2>
        <p>Measure the free space at home. We show only the things that go in, and draw them for you.</p>
        <SpaceFields v-model="space" dark />
        <button class="btn" type="submit"><span aria-live="polite">{{ total ? `See ${plural(total, "product")} that ${total === 1 ? "fits" : "fit"}` : "Nothing fits. Try a larger space" }}</span></button>
      </form>
      <SpaceDrawing class="drawing" :space="space" :cards="cards" />
    </div>
  </section>
</template>

<style scoped>
.fit { background: var(--rod); color: var(--on); margin-top: clamp(3rem, 7vw, 6rem); }
.wrap { display: grid; grid-template-columns: minmax(20rem, 5fr) 7fr; gap: clamp(1.5rem, 5vw, 5rem); align-items: end; }
.ask { display: grid; gap: 1.25rem; justify-items: start; align-self: center; padding-block: clamp(2.5rem, 5vw, 4.5rem); }
h2 { font-size: var(--t-8); font-weight: 800; letter-spacing: -0.03em; line-height: 0.95; }
p { max-width: 26rem; font-size: var(--t-4); }
.drawing { width: 100%; height: clamp(20rem, 36vw, 32rem); }
@media (max-width: 52rem) { .wrap { grid-template-columns: 1fr; gap: 0; } .ask { padding-bottom: 1.5rem; } .drawing { height: auto; aspect-ratio: 700 / 460; } }
</style>
