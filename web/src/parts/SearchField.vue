<script setup lang="ts">
// The search box with suggestions. It follows the combobox pattern: arrows move, Enter opens, Escape closes.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Icon from "./Icon.vue";
import Photo from "./Photo.vue";
import { optionsOf, thatFit } from "./suggest";
import type { Suggestions } from "../engine/types";
import { productCount } from "../shop/catalogue";
import { engine } from "../shop/store";

const route = useRoute();
const router = useRouter();
const text = ref("");
const open = ref(false);
const active = ref(-1);
const found = ref<Suggestions | null>(null);
const box = ref<HTMLInputElement>();

onMounted(() => watch(() => route.query.q, (q) => { text.value = typeof q === "string" ? q : ""; }, { immediate: true }));

/** The room below the box, in rem. A keyboard on the screen makes it smaller. */
const room = ref(40);
function measure() {
  const screen = window.visualViewport;
  const top = box.value!.getBoundingClientRect().bottom - (screen?.offsetTop ?? 0);
  room.value = ((screen?.height ?? window.innerHeight) - top) / parseFloat(getComputedStyle(document.documentElement).fontSize);
}
onMounted(() => window.visualViewport?.addEventListener("resize", measure));
onBeforeUnmount(() => window.visualViewport?.removeEventListener("resize", measure));
/** What the panel needs around the options: its edge and padding, the air below it, and the line about a typing mistake. */
const around = computed(() => (found.value?.corrected.length ? 4.5 : 2.25));
const options = computed(() => (found.value ? thatFit(optionsOf(found.value), room.value - around.value) : []));

let turn = 0;
watch(text, async (t) => {
  active.value = -1;
  const mine = ++turn;
  if (t.trim().length < 2) { found.value = null; return; }
  const result = await engine().then((e) => e.suggest(t, null)).catch(() => null);
  if (mine !== turn) return;
  measure();
  found.value = result;
  active.value = -1;
});

function go(to: string) {
  open.value = false;
  box.value?.blur();
  void router.push(to);
}
function submit() {
  const chosen = options.value[active.value];
  if (chosen) go(chosen.to);
  else if (text.value.trim()) go(`/search?q=${encodeURIComponent(text.value.trim())}`);
}
function key(event: KeyboardEvent) {
  const n = options.value.length;
  if (event.key === "Escape") { if (open.value && n) event.preventDefault(); open.value = false; active.value = -1; }
  if ((event.key === "ArrowDown" || event.key === "ArrowUp") && n) {
    event.preventDefault();
    open.value = true;
    const step = event.key === "ArrowDown" ? 1 : -1;
    active.value = active.value < 0 && step < 0 ? n - 1 : (active.value + step + n) % n;
    void nextTick(() => document.getElementById(`found-${active.value}`)?.scrollIntoView({ block: "nearest" }));
  }
}
const shown = computed(() => open.value && options.value.length > 0);
</script>

<template>
  <form class="search" role="search" action="/search" @submit.prevent="submit" @focusout="(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) open = false }">
    <label class="hide" for="q">Search products</label>
    <input
      id="q" ref="box" v-model="text" name="q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="120"
      :placeholder="`Search ${productCount} products, for example lamp under 40 cm`"
      role="combobox" aria-autocomplete="list" aria-controls="found" :aria-expanded="shown" :aria-activedescendant="active >= 0 && shown ? `found-${active}` : undefined"
      @focus="open = true; measure(); engine()" @input="open = true" @keydown="key"
    />
    <button type="submit" aria-label="Search"><Icon name="search" :size="22" /></button>
    <div :hidden="!shown" class="panel">
      <p v-if="found?.corrected.length" class="fixed">Showing results for <strong>{{ found.corrected.map((c) => c.to).join(" ") }}</strong></p>
      <ul id="found" role="listbox" aria-label="Suggestions">
        <li
          v-for="(o, i) in options" :id="`found-${i}`" :key="o.key" role="option" :aria-selected="i === active" :class="[o.kind, { on: i === active }]"
          @mousedown.prevent @click="go(o.to)" @mousemove="active = i"
        >
          <span v-if="o.photo" class="pic" :class="`rod-${o.photo.size_class}`"><Photo :photo="o.photo.colours[o.photo.colour]!.photo" alt="" sizes="48px" /></span>
          <Icon v-else :name="o.kind === 'search' ? 'search' : 'tag'" :size="18" />
          <span class="label">{{ o.label }}</span><span v-if="o.sub" class="sub num">{{ o.sub }}</span>
        </li>
      </ul>
    </div>
  </form>
</template>

<style scoped>
.search { position: relative; display: flex; flex: 1; min-width: 0; }
input { flex: 1; min-width: 0; height: 3rem; padding: 0 0.875rem; border: 2px solid var(--ink); border-right: 0; border-radius: var(--r) 0 0 var(--r); background: #fff; appearance: none; text-overflow: ellipsis; }
input::placeholder { color: var(--soft); opacity: 1; }
input::-webkit-search-cancel-button { display: none; }
input:focus-visible { outline-offset: 0; border-radius: var(--r) 0 0 var(--r); box-shadow: none; }
button { width: 3.5rem; height: 3rem; display: grid; place-items: center; background: var(--ink); color: #fff; border-radius: 0 var(--r) var(--r) 0; transition: background var(--quick); }
button:hover { background: var(--ink-2); }
.panel { position: absolute; z-index: 30; top: calc(100% + 0.375rem); left: 0; right: 0; padding: 0.5rem; background: #fff; border: 2px solid var(--ink); border-radius: var(--r); box-shadow: 0 18px 40px -18px rgb(29 26 34 / 0.45); }
.fixed { padding: 0.375rem 0.625rem 0.5rem; font-size: var(--t-2); color: var(--soft); }
.fixed strong { color: var(--ink); }
li { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; padding: 0.25rem 0.625rem; border-radius: var(--r); cursor: pointer; }
li.on { background: var(--ground-2); }
.product { min-height: 3.75rem; }
.search li.search .label { font-weight: 650; }
.label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.sub { color: var(--soft); font-size: var(--t-2); white-space: nowrap; }
.pic { width: 3.25rem; height: 3.25rem; padding: 0.25rem; background: var(--wash); border-radius: var(--r); flex: none; }
.pic img { width: 100%; height: 100%; object-fit: contain; }
</style>
