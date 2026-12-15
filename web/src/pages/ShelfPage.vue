<script setup lang="ts">
import { onMounted, ref } from "vue";
import { engine } from "../engine/client";
import type { Stats } from "../engine/protocol";

type State = { kind: "loading" } | { kind: "ready"; stats: Stats; ms: number } | { kind: "failed"; message: string };
const state = ref<State>({ kind: "loading" });

async function load() {
  state.value = { kind: "loading" };
  try {
    const { value, ms } = await engine().call("stats");
    state.value = { kind: "ready", stats: value, ms };
  } catch (err) {
    state.value = { kind: "failed", message: err instanceof Error ? err.message : String(err) };
  }
}
onMounted(load);
</script>

<template>
  <section aria-labelledby="shelf-title">
    <h1 id="shelf-title" class="title">The shelf</h1>
    <p v-if="state.kind === 'loading'" class="lede" aria-live="polite">Loading the engine…</p>
    <p v-else-if="state.kind === 'ready'" class="lede" data-testid="shelf-count">
      <span class="num">{{ state.stats.books }}</span> public-domain books from
      <span class="num">{{ state.stats.cultures }}</span> cultures, indexed by a Rust engine in your browser.
    </p>
    <div v-else class="lede failed" role="alert">
      <p>The engine did not start: {{ state.message }}</p>
      <button type="button" @click="load">Try again</button>
    </div>
  </section>
</template>

<style scoped>
.title { font-family: var(--serif); font-size: clamp(32px, 5vw, 48px); font-weight: 600; }
.lede { font-size: 18px; color: var(--ink-2); max-width: 60ch; }
.failed { color: var(--danger); }
</style>
