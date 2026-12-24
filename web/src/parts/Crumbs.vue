<script setup lang="ts">
defineProps<{ trail: { name: string; to: string }[]; here: string }>();
</script>

<template>
  <nav class="crumbs" aria-label="Breadcrumb">
    <ol>
      <li><RouterLink to="/">Home</RouterLink></li>
      <li v-for="c in trail" :key="c.to"><RouterLink :to="c.to">{{ c.name }}</RouterLink></li>
      <li aria-current="page">{{ here }}</li>
    </ol>
  </nav>
</template>

<style scoped>
ol { display: flex; flex-wrap: wrap; font-size: var(--t-2); color: var(--soft); }
li { display: flex; align-items: center; min-height: 2rem; }
li + li::before { content: ""; width: 0.375rem; height: 0.375rem; margin: 0 0.625rem; border: solid var(--line-2); border-width: 1.5px 1.5px 0 0; transform: rotate(45deg); }
a { text-decoration: none; padding: 0.25rem 0; }
a:hover { text-decoration: underline; color: var(--ink); }
/* The heading under the crumbs gives the same name. */
@media (max-width: 40rem) { li:last-child:not(:only-child) { display: none; } }
</style>
