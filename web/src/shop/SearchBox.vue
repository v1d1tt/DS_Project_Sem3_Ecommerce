<script setup lang="ts">
// Search input with an inline completion from the trie. → or End at the end
// accepts it; Tab is left alone, so it always moves focus on. The completion
// is drawn behind the text, aligned by a mirror span.
import { computed } from "vue";

const props = defineProps<{ completion: string | null; count: number | null; total: number }>();
const query = defineModel<string>({ required: true });

/** The part of the completion still to type, if the query ends with its start. */
const rest = computed(() => {
  const c = props.completion;
  if (!c) return "";
  const m = query.value.match(/([\p{L}\p{N}]+)$/u);
  if (!m) return "";
  const typed = m[1]!.toLowerCase();
  return c.startsWith(typed) ? c.slice(typed.length) : "";
});

function onKey(e: KeyboardEvent) {
  const input = e.target as HTMLInputElement;
  const atEnd = input.selectionStart === query.value.length;
  if (rest.value && atEnd && (e.key === "ArrowRight" || e.key === "End")) {
    e.preventDefault();
    query.value += rest.value;
  } else if (e.key === "Escape" && query.value) {
    query.value = "";
  }
}
</script>

<template>
  <div class="search">
    <label for="q">Search the catalogue</label>
    <div class="field">
      <span class="mirror" aria-hidden="true"><span class="typed">{{ query }}</span><span class="rest">{{ rest }}</span></span>
      <input
        id="q"
        v-model="query"
        type="search"
        autocomplete="off"
        spellcheck="false"
        maxlength="64"
        placeholder=""
        aria-describedby="q-hint q-count"
        @keydown="onKey"
      />
    </div>
    <p id="q-hint" class="hint">
      <template v-if="rest">Press → or End to complete “{{ completion }}”.</template>
      <template v-else>Title, author, translator, culture or theme. Try “saga”, “gods” or “ganguli”.</template>
    </p>
    <p id="q-count" class="count num" aria-live="polite">
      <template v-if="count !== null">{{ count }} of {{ total }} books</template>
    </p>
  </div>
</template>

<style scoped>
.search { display: grid; grid-template-columns: 1fr auto; gap: 6px 16px; align-items: end; }
label { grid-column: 1 / -1; font-size: 14px; font-weight: 600; }
.field { position: relative; grid-column: 1 / -1; }
input, .mirror {
  font: 20px/1.4 var(--serif); padding: 12px 14px; width: 100%;
  border: 1.5px solid var(--ink); border-radius: var(--r-2); letter-spacing: 0;
}
input { background: transparent; position: relative; }
input:focus-visible { outline: 3px solid var(--signal-soft); outline-offset: 0; border-color: var(--signal); }
input::-webkit-search-cancel-button { cursor: pointer; }
.mirror { position: absolute; inset: 0; border-color: transparent; background: var(--card); white-space: pre; overflow: hidden; pointer-events: none; }
.typed { color: transparent; }
.rest { color: var(--ink-3); }
.hint, .count { margin: 0; font-size: 13px; color: var(--ink-2); }
.count { text-align: right; }
</style>
