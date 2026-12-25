<script setup lang="ts">
import TextPage from "../parts/TextPage.vue";
import { store } from "../shop/catalogue";
</script>

<template>
  <TextPage title="Terms" :line="`${store.name} is a demonstration. It looks like a store, but it sells nothing.`">
    <section class="prose">
      <h2>What this is</h2>
      <p>{{ store.name }} is a software project. It shows how a store can work when every product appears at its true size. You can search, fill a cart, place an order and track it. All of that happens in your browser.</p>
    </section>
    <section class="prose">
      <h2>What it is not</h2>
      <ul>
        <li>An order here is not a contract. Nothing is shipped and nothing is charged.</li>
        <li>The site never asks for a card. If a page that looks like this one does, close it.</li>
        <li>The sign-in is for show, and protects nothing. Use a password that you use nowhere else.</li>
        <li>The makers, products, prices and reviews are made up. Any match with a real name is a coincidence.</li>
      </ul>
    </section>
    <section class="prose">
      <h2>Measurements</h2>
      <p>The measurements come from an open data set, and some of them are estimates. Don't cut wood or buy furniture elsewhere based on them.</p>
    </section>
    <section class="prose">
      <h2>Reuse</h2>
      <p>The code is open under the Apache License 2.0. The photos and 3D models have their own licence and authors, named in the <RouterLink to="/credits">credits</RouterLink>.</p>
    </section>
  </TextPage>
</template>
