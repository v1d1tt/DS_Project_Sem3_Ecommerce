<script setup lang="ts">
import { RouterLink } from "vue-router";
</script>

<template>
  <section class="nf">
    <h1>No card in this drawer</h1>
    <p>The page you asked for is not in the catalogue.</p>
    <RouterLink to="/">Back to the shelf</RouterLink>
  </section>
</template>

<style scoped>
.nf h1 { font-family: var(--serif); font-size: 36px; }
</style>
