<script setup lang="ts">
import TextPage from "../parts/TextPage.vue";
import { store } from "../shop/catalogue";
</script>

<template>
  <TextPage :rod="7" title="Terms" :line="`${store.name} is a demonstration. It looks like a store, but it sells nothing.`">
    <section class="prose">
      <h2>What this is</h2>
      <p>{{ store.name }} is a software project that shows how a store can work when every product has its true size. You can search, fill a cart, place an order and follow it. All of that happens in your browser.</p>
    </section>
    <section class="prose">
      <h2>What it is not</h2>
      <ul>
        <li>An order here is not a contract. Nobody sends anything, and nobody charges anything.</li>
        <li>The site never asks for a card or a password. If a page that looks like this one does, close it.</li>
        <li>The makers, products, prices and reviews are made up. If a name is the same as a real one, that is chance.</li>
      </ul>
    </section>
    <section class="prose">
      <h2>Measures</h2>
      <p>The measures come from an open data set, and some of them are estimates. Do not cut wood or buy furniture elsewhere with the numbers from this site.</p>
    </section>
    <section class="prose">
      <h2>Use of the parts</h2>
      <p>The code is open under the Apache License 2.0. The photos and 3D models have their own licence and authors, named in the <RouterLink to="/credits">credits</RouterLink>.</p>
    </section>
  </TextPage>
</template>
