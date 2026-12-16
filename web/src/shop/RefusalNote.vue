<script setup lang="ts">
// The engine's reason for refusing an event. A full order desk cannot be
// fixed by another click, so it comes with "Start over" instead.
import { computed, ref } from "vue";
import { DESK_FULL, startOver } from "./session";

const props = defineProps<{ message: string }>();
const deskFull = computed(() => props.message.startsWith(DESK_FULL));

const resetting = ref(false);
const resetFailed = ref("");
async function reset() {
  resetting.value = true;
  resetFailed.value = "";
  try {
    await startOver();
  } catch (err) {
    resetFailed.value = err instanceof Error ? err.message : String(err);
    resetting.value = false;
  }
}
</script>

<template>
  <div v-if="deskFull" class="full" role="alert">
    <p>The demo desk is full in this browser, so no more orders can be placed or served.</p>
    <button type="button" class="btn" :disabled="resetting" @click="reset">Start over</button>
    <p v-if="resetFailed" class="err">Starting over did not work: {{ resetFailed }}.</p>
  </div>
  <p v-else class="err" role="alert">{{ message }}</p>
</template>

<style scoped>
.err { color: var(--danger); margin: 0; }
.full { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 12px 16px; border: 1.5px solid var(--danger); border-radius: var(--r-2); background: var(--card); }
.full p { margin: 0; }
.full .err { flex-basis: 100%; }
.btn { border: 1.5px solid var(--ink); background: var(--card); color: var(--ink); padding: 8px 14px; border-radius: var(--r-2); cursor: pointer; }
.btn:active:not(:disabled) { transform: scale(0.97); }
.btn:disabled { border-color: var(--rule); color: var(--ink-3); cursor: default; }
</style>
