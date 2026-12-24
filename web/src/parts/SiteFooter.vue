<script setup lang="ts">
import Logo from "./Logo.vue";
import { departments, store } from "../shop/catalogue";
const stairs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
</script>

<template>
  <footer class="no-print">
    <div class="stairs" aria-hidden="true"><span v-for="n in stairs" :key="n" :class="[`rod-${n}`, `len-${n}`]"></span></div>
    <div class="ground on-dark">
      <div class="wrap cols">
        <div class="about">
          <Logo />
          <p>{{ store.tagline }}. Every product is measured in three directions and drawn at one scale.</p>
          <p class="note">This is a demonstration store. Orders are not real, no card is asked for, and reviews are samples.</p>
        </div>
        <nav aria-label="Shop"><h2>Shop</h2>
          <ul><li v-for="d in departments" :key="d.id"><RouterLink :to="`/d/${d.id}`">{{ d.name }}</RouterLink></li></ul>
        </nav>
        <nav aria-label="Service"><h2>Service</h2>
          <ul>
            <li><RouterLink to="/orders">Track an order</RouterLink></li>
            <li><RouterLink to="/help#delivery">Delivery</RouterLink></li>
            <li><RouterLink to="/help#returns">Returns within {{ store.returnsDays }} days</RouterLink></li>
            <li><RouterLink to="/help#shoe-sizes">Shoe sizes</RouterLink></li>
            <li><RouterLink to="/help">All help</RouterLink></li>
          </ul>
        </nav>
        <nav aria-label="About"><h2>{{ store.name }}</h2>
          <ul>
            <li><RouterLink to="/measure">How we measure</RouterLink></li>
            <li><RouterLink to="/fit">Will it fit?</RouterLink></li>
            <li><RouterLink to="/deals">Deals</RouterLink></li>
            <li><RouterLink to="/manager">Store manager</RouterLink></li>
            <li><RouterLink to="/credits">Photo credits</RouterLink></li>
          </ul>
        </nav>
      </div>
      <div class="wrap last">
        <p>Product photos and 3D models: Amazon.com, CC BY 4.0, changed. <RouterLink to="/credits">Full credits</RouterLink></p>
        <ul><li><RouterLink to="/terms">Terms</RouterLink></li><li><RouterLink to="/privacy">Privacy</RouterLink></li><li><a href="https://github.com/v1d1tt/DS_Project_Sem3_Ecommerce">Source code</a></li></ul>
      </div>
    </div>
  </footer>
</template>

<style scoped>
footer { margin-top: auto; padding-top: 5rem; }
.stairs { display: grid; grid-template-columns: repeat(10, 1fr); align-items: end; height: 7.5rem; }
.stairs span { height: calc(var(--len) * 10%); background: var(--rod); }
.ground { background: var(--ink); color: #fff; }
.cols { display: grid; grid-template-columns: 1.5fr 1.3fr 1fr 1fr; gap: 2.5rem; padding-block: 3.5rem 2.5rem; }
.about { display: grid; gap: 1.25rem; align-content: start; max-width: 24rem; }
.note { color: #cdc9d4; font-size: var(--t-2); }
h2 { font-size: var(--t-3); margin-bottom: 0.5rem; }
nav li a, .last a { display: inline-flex; align-items: center; min-height: var(--tap-row); min-width: var(--tap-row); color: #e6e3ea; text-decoration: none; }
nav li a:hover, .last a:hover { color: #fff; text-decoration: underline; }
nav:first-of-type ul { columns: 2; column-gap: 1.5rem; }
.last { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem 2rem; padding-block: 1.25rem 2rem; font-size: var(--t-2); color: #cdc9d4; }
.last p a { text-decoration: underline; }
.last ul { display: flex; gap: 1.5rem; }
@media (max-width: 60rem) { .cols { grid-template-columns: 1fr 1fr; } .about, nav:first-of-type { grid-column: 1 / -1; } .stairs { height: 4.5rem; } footer { padding-top: 3.5rem; } }
</style>
