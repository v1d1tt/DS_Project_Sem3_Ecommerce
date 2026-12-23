<script setup lang="ts">
import Icon from "./Icon.vue";
const { value, max, label } = defineProps<{ value: number; max: number; label: string }>();
const emit = defineEmits<{ change: [qty: number] }>();
function typed(event: Event) {
  const box = event.target as HTMLInputElement;
  const n = Math.min(max, Math.max(1, Math.round(Number(box.value)) || 1));
  box.value = String(n);
  if (n !== value) emit("change", n);
}
</script>

<template>
  <div class="qty" role="group" :aria-label="label">
    <button type="button" aria-label="One less" :disabled="value <= 1" @click="emit('change', value - 1)"><Icon name="minus" :size="18" /></button>
    <input class="num" type="text" inputmode="numeric" :value="value" :aria-label="label" @change="typed" @focus="($event.target as HTMLInputElement).select()" />
    <button type="button" aria-label="One more" :disabled="value >= max" @click="emit('change', value + 1)"><Icon name="plus" :size="18" /></button>
  </div>
</template>

<style scoped>
.qty { display: inline-flex; border: 2px solid var(--line-2); border-radius: var(--r); background: #fff; height: 3rem; }
.qty:hover { border-color: var(--soft); }
button { width: 2.75rem; display: grid; place-items: center; }
button:hover:not(:disabled) { background: var(--ground-2); }
button:disabled { color: var(--line-2); }
input { width: 2.5rem; border: 0; text-align: center; font-weight: 700; background: transparent; }
</style>
