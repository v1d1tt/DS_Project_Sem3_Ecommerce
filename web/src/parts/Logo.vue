<script setup lang="ts">
import { store } from "../shop/catalogue";
defineProps<{ light?: boolean }>();
</script>

<template>
  <span class="logo">
    <svg width="34" height="33" viewBox="0 0 30 29" aria-hidden="true">
      <rect width="6" height="5" rx=".8" fill="#d2372a" />
      <rect y="6" width="9" height="5" rx=".8" fill="#8fc241" />
      <rect y="12" width="15" height="5" rx=".8" fill="#ffc826" />
      <rect y="18" width="27" height="5" rx=".8" fill="#2456c0" />
      <rect y="24" width="30" height="5" rx=".8" fill="#f57d22" />
    </svg>
    <span class="name">{{ store.name }}</span>
  </span>
</template>

<style scoped>
.logo { display: inline-flex; align-items: flex-end; gap: 0.625rem; }
.name { font-size: 1.75rem; font-weight: 800; letter-spacing: -0.02em; line-height: 0.82; }
</style>
