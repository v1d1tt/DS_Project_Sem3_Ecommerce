<script setup lang="ts">
import { computed } from "vue";
import Icon from "./Icon.vue";
import { act } from "../shop/say";
import { savedItems } from "../shop/store";

const { item, name, text = false } = defineProps<{ item: number; name: string; text?: boolean }>();
const on = computed(() => savedItems.value.has(item));
const flip = () => {
  const next = !on.value;
  void act({ type: "save", item, on: next }, next ? `${name} is saved.` : `${name} was removed from your saved items.`, { type: "save", item, on: !next });
};
</script>

<template>
  <button type="button" class="save" :class="{ on, text }" :aria-pressed="on" :aria-label="text ? undefined : `Save ${name}`" @click="flip">
    <Icon name="heart" :size="22" /><span v-if="text">{{ on ? "Saved" : "Save" }}</span>
  </button>
</template>

<style scoped>
.save { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: var(--r); transition: background var(--quick), transform var(--quick); }
.save:hover { background: rgb(255 255 255 / 0.7); }
.save:active { transform: scale(0.94); }
.save :deep(path) { transition: fill var(--quick); fill: transparent; }
.save.on :deep(path) { fill: var(--rod-2); stroke: var(--rod-2); }
.text { display: inline-flex; gap: 0.5rem; width: auto; min-height: 3rem; padding: 0 1rem; font-weight: 700; border: 2px solid var(--ink); align-items: center; }
.text:hover { background: var(--ground-2); }
</style>
