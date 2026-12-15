<script setup lang="ts">
// Small covers of the last books the reader opened, newest first. Hidden when there are none.
import { computed } from "vue";
import { RouterLink } from "vue-router";
import BookCover from "./BookCover.vue";
import { useCatalog } from "./catalog";
import { view } from "./session";

const props = defineProps<{ exclude?: number }>();
const { books } = useCatalog();

const shown = computed(() => {
  const all = books.value;
  if (!all) return [];
  return view.value.recent.filter((i) => i !== props.exclude).map((i) => all[i]).filter((b) => b !== undefined);
});
</script>

<template>
  <section v-if="shown.length" class="recent" aria-labelledby="recent-title">
    <h2 id="recent-title">Recently viewed</h2>
    <ul>
      <li v-for="b in shown" :key="b.index">
        <RouterLink :to="`/book/${b.id}`" :title="b.title" :aria-label="b.title"><BookCover :book="b" size="s" aria-hidden="true" /></RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.recent { display: grid; gap: 8px; }
h2 { font-size: 14px; font-weight: 600; font-family: var(--ui); }
ul { list-style: none; margin: 0; padding: 0; display: flex; gap: 12px; flex-wrap: wrap; }
li { width: 52px; }
a { display: block; text-decoration: none; }
a :deep(.cover) { transition: transform 180ms cubic-bezier(0.2, 0.7, 0.2, 1); }
a:hover :deep(.cover) { transform: translateY(-2px); }
</style>
