<script setup lang="ts">
// The ten rods side by side, as decoration. They stand for the store itself, not for the size of a thing.
const steps = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
</script>

<template>
  <div class="stairs" aria-hidden="true"><span v-for="n in steps" :key="n" :class="[`rod-${n}`, `len-${n}`]"></span></div>
</template>

<style scoped>
.stairs { display: grid; grid-template-columns: repeat(10, 1fr); align-items: end; height: 7.5rem; }
.stairs span { height: calc(var(--len) * 10%); background: var(--rod); }
</style>
