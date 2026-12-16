<script setup lang="ts">
// Quantity 1 to 99. Typing a number outside the range shows a hint, and when
// the field is left the value is pulled back into the range.
import { computed, ref, watch } from "vue";

const MIN = 1;
const MAX = 99;
const props = defineProps<{ label: string; id: string; hideLabel?: boolean }>();
const qty = defineModel<number>({ required: true });
const emit = defineEmits<{ commit: [qty: number] }>();

const draft = ref(String(qty.value));
watch(qty, (q) => (draft.value = String(q)));

const parsed = computed(() => (draft.value.trim() === "" ? NaN : Number(draft.value)));
const outOfRange = computed(() => Number.isFinite(parsed.value) && (parsed.value < MIN || parsed.value > MAX));

function set(next: number) {
  const clamped = Math.min(MAX, Math.max(MIN, Math.trunc(next)));
  draft.value = String(clamped);
  if (clamped !== qty.value) {
    qty.value = clamped;
    emit("commit", clamped);
  }
}
function onInput() {
  // Update live only for a valid number; the rest waits for the field to be left.
  if (Number.isInteger(parsed.value) && !outOfRange.value) set(parsed.value);
}
function settle() {
  set(Number.isFinite(parsed.value) ? parsed.value : qty.value);
}
</script>

<template>
  <div class="stepper">
    <label :for="id" :class="{ 'visually-hidden': hideLabel }">{{ label }}</label>
    <div class="ctl">
      <button type="button" :aria-label="`One less, ${props.label.toLowerCase()}`" :disabled="qty <= MIN" @click="set(qty - 1)">−</button>
      <input
        :id="id"
        v-model="draft"
        class="num"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        :aria-invalid="outOfRange"
        :aria-describedby="`${id}-hint`"
        @input="onInput"
        @change="settle"
        @blur="settle"
        @keydown.enter.prevent="settle"
      />
      <button type="button" :aria-label="`One more, ${props.label.toLowerCase()}`" :disabled="qty >= MAX" @click="set(qty + 1)">+</button>
    </div>
    <p :id="`${id}-hint`" class="hint" :class="{ bad: outOfRange }" role="status">
      <template v-if="outOfRange">Use a number from {{ MIN }} to {{ MAX }}.</template>
    </p>
  </div>
</template>

<style scoped>
.stepper { display: grid; gap: 4px; justify-items: start; }
label { font-size: 14px; font-weight: 600; }
.ctl { display: flex; border: 1.5px solid var(--ink); border-radius: var(--r-2); background: var(--card); }
button { width: 36px; border: 0; background: transparent; cursor: pointer; font-size: 18px; line-height: 1; transition: transform 120ms; }
button:active:not(:disabled) { transform: scale(0.97); }
button:disabled { color: var(--ink-3); cursor: default; }
input { width: 52px; border: 0; border-inline: 1px solid var(--rule); text-align: center; background: transparent; padding: 8px 0; }
input[aria-invalid="true"] { color: var(--danger); }
.hint { margin: 0; font-size: 13px; color: var(--ink-2); }
.hint.bad { color: var(--danger); }
@media (max-width: 640px) {
  button { width: 44px; min-height: 44px; }
}
</style>
