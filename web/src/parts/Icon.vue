<script setup lang="ts">
import { ICONS, type IconName } from "./icons";
const { name, size = 24 } = defineProps<{ name: IconName; size?: number }>();
</script>

<template>
  <svg class="icon" :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">
    <path :d="ICONS[name]" />
  </svg>
</template>

<style scoped>
.icon { flex: none; }
</style>
