<script setup lang="ts">
import { RouterLink } from "vue-router";
</script>

<template>
  <section class="nf" aria-labelledby="nf-title">
    <h1 id="nf-title">No card in this drawer</h1>
    <p>The page you asked for is not in the catalogue.</p>
    <RouterLink to="/" class="btn primary">Back to the shelf</RouterLink>
  </section>
</template>

<style scoped>
.nf { display: grid; gap: 16px; justify-items: start; }
.nf h1 { font-family: var(--serif); font-size: clamp(30px, 4.4vw, 44px); font-weight: 600; }
.nf p { margin: 0; color: var(--ink-2); }
.btn { display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; border: 1.5px solid var(--ink); background: var(--ink); color: var(--paper); padding: 0 16px; border-radius: var(--r-2); }
.btn:active { transform: scale(0.97); }
</style>
