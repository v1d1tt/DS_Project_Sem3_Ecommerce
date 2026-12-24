<script setup lang="ts">
// The head of the checkout. It has only the ways that help to finish an order.
import Icon from "./Icon.vue";
import Logo from "./Logo.vue";
import { store } from "../shop/catalogue";
</script>

<template>
  <header class="no-print">
    <div class="wrap">
      <RouterLink to="/" class="home" :aria-label="`${store.name}, home page`"><Logo /></RouterLink>
      <RouterLink to="/cart" class="back"><Icon name="left" :size="18" />Back to cart</RouterLink>
      <RouterLink to="/help">Help</RouterLink>
    </div>
  </header>
</template>

<style scoped>
header { background: var(--ground); }
.wrap { display: flex; align-items: center; gap: 0.5rem 1.5rem; min-height: 4.5rem; }
a { display: inline-flex; align-items: center; gap: 0.375rem; min-height: 2.75rem; font-weight: 650; text-decoration: none; }
a:not(.home):hover { text-decoration: underline; }
.home { margin-right: auto; }
@media (max-width: 40rem) { .wrap { column-gap: 1rem; min-height: 4rem; } a { font-size: var(--t-2); } }
</style>
