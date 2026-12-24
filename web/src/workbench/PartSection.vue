<script setup lang="ts">
// One component: its name, its file and all its states, at full or at phone width.
import { onBeforeUnmount, ref } from "vue";
import { useRouter } from "vue-router";
import State from "./State.vue";
import type { Stated } from "./states";

const { part, frame } = defineProps<{ part: Stated & { name: string; path: string }; /** True inside the phone frame. */ frame: boolean }>();
const phone = ref(false);
const src = useRouter().resolve({ path: "/workbench", query: { part: part.name, frame: 1 } }).href;
/** The Vue plugin of Vite gives each component its file, in development only. */
const file = (part.component as { __file?: string }).__file ?? part.path;
const editor = `/__open-in-editor?file=${encodeURIComponent(file)}`;
const open = () => void fetch(editor);

let watcher: ResizeObserver | undefined;
/** The frame is as high as what it shows. */
function fit(event: Event) {
  const box = event.target as HTMLIFrameElement;
  const body = box.contentDocument!.body;
  watcher?.disconnect();
  watcher = new ResizeObserver(() => { box.style.height = `${body.scrollHeight}px`; });
  watcher.observe(body);
}
onBeforeUnmount(() => watcher?.disconnect());
</script>

<template>
  <section class="part" :aria-label="part.name">
    <header v-if="!frame">
      <h2><RouterLink :to="{ query: { part: part.name } }">{{ part.name }}</RouterLink></h2>
      <p>{{ part.about }}</p>
      <a class="link small file" :href="editor" title="Open in the editor" @click.prevent="open">{{ part.path }}</a>
      <div class="widths" role="group" :aria-label="`Width of ${part.name}`">
        <button type="button" :aria-pressed="!phone" @click="phone = false">Full width</button>
        <button type="button" :aria-pressed="phone" @click="phone = true">Phone, 390 px</button>
      </div>
    </header>
    <div v-if="phone" class="phone"><iframe :src="src" :title="`${part.name} at phone width`" @load="fit"></iframe></div>
    <div v-else class="states">
      <State v-for="(state, label) in part.list" :key="label" :part="part" :label="String(label)" :state="state" />
    </div>
  </section>
</template>

<style scoped>
header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 1rem; margin-bottom: 0.75rem; }
h2 { font-size: var(--t-5); }
h2 a { text-decoration: none; }
h2 a:hover { text-decoration: underline; }
.file { font-weight: 400; overflow-wrap: anywhere; }
.widths { display: flex; margin-left: auto; }
.widths button { min-height: var(--tap-row); padding: 0 0.625rem; border: 2px solid var(--line-2); font-size: var(--t-2); font-weight: 650; }
.widths button:first-child { border-radius: var(--r) 0 0 var(--r); }
.widths button:last-child { border-radius: 0 var(--r) var(--r) 0; }
.widths [aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: #fff; }
.states { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0.75rem 1.25rem; }
.phone { overflow-x: auto; }
/* 390 px inside the line. */
iframe { display: block; width: 392px; height: 20rem; border: 1px solid var(--ink); }
</style>
