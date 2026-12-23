<script setup lang="ts">
import { computed } from "vue";
import Icon from "./Icon.vue";
import { act } from "../shop/say";
import { compareItems } from "../shop/store";

const { item, name, text = false } = defineProps<{ item: number; name: string; text?: boolean }>();
const on = computed(() => compareItems.value.has(item));
const flip = () => void act({ type: "compare", item, on: !on.value });
</script>

<template>
  <button type="button" class="compare" :class="{ on, text }" :aria-pressed="on" :aria-label="text ? undefined : `Compare ${name}`" @click="flip">
    <Icon :name="on ? 'check' : 'compare'" :size="22" /><span v-if="text">{{ on ? "In your comparison" : "Compare" }}</span>
  </button>
</template>

<style scoped>
.compare { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: var(--r); transition: background var(--quick); }
.compare:hover { background: rgb(255 255 255 / 0.7); }
.compare.on:not(.text) { background: var(--ink); color: #fff; }
.text { display: inline-flex; gap: 0.5rem; width: auto; min-height: 3rem; padding: 0 1rem; font-weight: 700; border: 2px solid var(--ink); align-items: center; }
.text:hover { background: var(--ground-2); }
</style>
