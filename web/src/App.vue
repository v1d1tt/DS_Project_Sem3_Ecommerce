<script setup lang="ts">
import { RouterLink, RouterView } from "vue-router";
</script>

<template>
  <div class="shell">
    <header class="top">
      <RouterLink to="/" class="mark" aria-label="Trie and True, home">
        <span class="mark-name">Trie &amp; True</span>
        <span class="mark-sub mono">myth &amp; history, indexed by hand</span>
      </RouterLink>
      <nav aria-label="Main">
        <RouterLink to="/">Shelf</RouterLink>
      </nav>
    </header>
    <main id="main">
      <RouterView />
    </main>
    <footer class="foot">
      <p>A demo shop: prices, stock and orders are made up and nothing is charged. Your cart and orders stay in this browser.</p>
    </footer>
  </div>
</template>

<style scoped>
.shell { max-width: 1240px; margin: 0 auto; padding: 0 clamp(16px, 4vw, 40px); }
.top {
  display: flex; align-items: center; justify-content: space-between; gap: var(--gap);
  padding: 20px 0 16px; border-bottom: 1px solid var(--ink);
}
.mark { text-decoration: none; display: grid; }
.mark-name { font-family: var(--serif); font-size: 28px; font-weight: 650; letter-spacing: -0.01em; }
.mark-sub { font-size: 12px; color: var(--ink-2); }
nav { display: flex; gap: 20px; }
nav a { text-decoration: none; color: var(--ink-2); padding: 6px 0; border-bottom: 2px solid transparent; }
nav a.router-link-exact-active { color: var(--ink); border-bottom-color: var(--ink); }
main { padding: 28px 0 64px; min-height: 60dvh; }
.foot { border-top: 1px solid var(--rule); color: var(--ink-2); font-size: 14px; padding: 16px 0 32px; }
</style>
