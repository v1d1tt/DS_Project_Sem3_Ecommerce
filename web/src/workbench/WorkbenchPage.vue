<script setup lang="ts">
// Each component of the store in each state. In development only.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { onBeforeRouteLeave, useRoute } from "vue-router";
import Foundations from "./Foundations.vue";
import { forget, fromState, note, watchShop } from "./log";
import PartSection from "./PartSection.vue";
import type { Stated } from "./states";

const found = import.meta.glob<Stated>("../**/*.states.ts", { eager: true, import: "default" });
const parts = computed(() => Object.entries(found).map(([key, stated]) => {
  const [folder, file] = key.split("/").slice(-2) as [string, string];
  const name = file.replace(".states.ts", "");
  return { ...stated, folder, name, path: `web/src/${folder}/${name}.vue` };
}).sort((a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name)));

const route = useRoute();
const chosen = computed(() => String(route.query.part ?? ""));
/** Inside the phone frame there is no list, no header and no footer. */
const frame = route.query.frame !== undefined;
const shown = computed(() => parts.value.filter((p) => !chosen.value || p.name === chosen.value));

const filter = ref("");
const folders = computed(() => {
  const text = filter.value.trim().toLowerCase();
  const match = parts.value.filter((p) => `${p.folder}/${p.name}`.toLowerCase().includes(text));
  return [...new Set(match.map((p) => p.folder))].map((folder) => ({ folder, list: match.filter((p) => p.folder === folder) }));
});
const title = (folder: string) => folder[0]!.toUpperCase() + folder.slice(1);

const content = ref<HTMLElement>();
watch(chosen, async () => { await nextTick(); content.value?.scrollIntoView(); });

// A link in a state must not take the developer away from the workbench.
onBeforeRouteLeave((to) => {
  if (!fromState()) return true;
  note(`go to: ${to.fullPath}`);
  return false;
});
const OUTSIDE = ["click", "keydown"] as const;
onMounted(() => {
  OUTSIDE.forEach((type) => addEventListener(type, forget, true));
  if (frame) document.documentElement.classList.add("bench-frame");
  void watchShop();
});
onBeforeUnmount(() => {
  OUTSIDE.forEach((type) => removeEventListener(type, forget, true));
  document.documentElement.classList.remove("bench-frame");
});
</script>

<template>
  <div class="workbench" :class="{ frame }">
    <nav v-if="!frame" aria-label="Components">
      <h1>Workbench</h1>
      <input v-model="filter" class="input" type="search" aria-label="Filter the components" placeholder="Filter" autocomplete="off" />
      <ul>
        <li><RouterLink :to="{ query: {} }" :class="{ on: !chosen }">All</RouterLink></li>
        <li><RouterLink :to="{ query: { part: 'Foundations' } }" :class="{ on: chosen === 'Foundations' }">Foundations</RouterLink></li>
      </ul>
      <template v-for="{ folder, list } in folders" :key="folder">
        <h2>{{ title(folder) }}</h2>
        <ul>
          <li v-for="p in list" :key="p.name">
            <RouterLink :to="{ query: { part: p.name } }" :class="{ on: chosen === p.name }">{{ p.name }}<span class="num">{{ Object.keys(p.list).length }}</span></RouterLink>
          </li>
        </ul>
      </template>
      <p v-if="!folders.length" class="hint">No component has this name.</p>
    </nav>
    <div ref="content" class="content">
      <Foundations v-if="!frame && (!chosen || chosen === 'Foundations')" />
      <PartSection v-for="p in shown" :key="p.name" :part="p" :frame="frame" />
      <p v-if="chosen !== 'Foundations' && !shown.length">No component has the name {{ chosen }}.</p>
    </div>
  </div>
</template>

<style scoped>
.workbench { display: grid; grid-template-columns: 15rem minmax(0, 1fr); align-items: start; }
nav { position: sticky; top: 0; max-height: 100dvh; overflow: auto; padding: 1rem; border-right: 1px solid var(--line); }
h1 { font-size: var(--t-5); margin-bottom: 0.75rem; }
h2 { font-size: var(--t-2); color: var(--soft); margin: 0.875rem 0 0.25rem; }
nav .input { min-height: var(--tap); margin-bottom: 0.5rem; }
nav a { display: flex; justify-content: space-between; align-items: center; min-height: var(--tap-row); padding: 0 0.5rem; border-radius: var(--r); font-size: var(--t-2); font-weight: 650; text-decoration: none; }
nav a:hover { background: var(--ground-2); }
nav a.on { background: var(--ink); color: #fff; }
nav .num { font-weight: 400; }
.content { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2.5rem; padding: 1.25rem; }
.content > * + * { padding-top: 2rem; border-top: 2px solid var(--ink); }
.frame { grid-template-columns: minmax(0, 1fr); }
.frame .content { padding: 0.75rem; }
@media (max-width: 52rem) {
  .workbench { grid-template-columns: minmax(0, 1fr); }
  nav { position: static; max-height: 18rem; border-right: 0; border-bottom: 2px solid var(--ink); }
  .content { padding: 1rem; }
}
</style>

<style>
/* The phone frame shows the states only. */
.bench-frame #app > :is(header, footer, .skip) { display: none; }
.bench-frame :is(body, #app, #main) { min-height: 0; }
</style>
