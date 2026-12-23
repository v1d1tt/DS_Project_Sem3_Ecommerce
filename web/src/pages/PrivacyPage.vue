<script setup lang="ts">
import TextPage from "../parts/TextPage.vue";

const KEPT = [
  { what: "Cart, saved items, comparison, orders and your reviews", why: "So that they are here when you come back" },
  { what: "Name, email and address from the checkout", why: "So that the next order needs no typing" },
  { what: "Units, your free space, your height and the size of your screen", why: "For the drawings at true scale" },
  { what: "Products you looked at", why: "For the row with that name" },
];
</script>

<template>
  <TextPage :rod="3" title="Privacy" line="What you do here stays in your browser. We get nothing.">
    <section class="prose">
      <h2>What your browser keeps</h2>
      <div class="table full">
        <table>
          <thead><tr><th scope="col">What</th><th scope="col">Why</th></tr></thead>
          <tbody><tr v-for="k in KEPT" :key="k.what"><th scope="row">{{ k.what }}</th><td>{{ k.why }}</td></tr></tbody>
        </table>
      </div>
      <p>All of it is in the storage of this browser and goes nowhere else. You can <RouterLink to="/account#data">download it or delete it</RouterLink> at any time.</p>
    </section>
    <section class="prose">
      <h2>What we do not do</h2>
      <ul>
        <li>No cookies, no advertising and no counting of visitors.</li>
        <li>No files from other sites. The browser gets everything from this address and is told to refuse the rest.</li>
        <li>No accounts and no emails.</li>
      </ul>
    </section>
    <section class="prose">
      <h2>What the host sees</h2>
      <p>The site is on the servers of Vercel. Like every web server, they see the internet address of a visitor and the files the browser asks for, and keep that for a short time to protect the service. Read their <a href="https://vercel.com/legal/privacy-policy">privacy notice</a> for details.</p>
    </section>
  </TextPage>
</template>
