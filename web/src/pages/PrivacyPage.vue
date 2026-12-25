<script setup lang="ts">
import TextPage from "../parts/TextPage.vue";

const KEPT = [
  { what: "Cart, saved items, comparison, orders and your reviews", why: "So they are here when you come back" },
  { what: "Name, email and address from the checkout", why: "So your next order needs no typing" },
  { what: "Units, your free space, your height and the size of your screen", why: "For the drawings at true scale" },
  { what: "Products you viewed", why: "For the row Recently viewed" },
  { what: "If you make an account: its name, its orders and a code made from your password", why: "So you can sign in again. The password itself is not kept" },
];
</script>

<template>
  <TextPage title="Privacy" line="What you do here stays in your browser. We get nothing.">
    <section class="prose">
      <h2>What your browser keeps</h2>
      <div class="table full">
        <table>
          <thead><tr><th scope="col">What</th><th scope="col">Why</th></tr></thead>
          <tbody><tr v-for="k in KEPT" :key="k.what"><th scope="row">{{ k.what }}</th><td>{{ k.why }}</td></tr></tbody>
        </table>
      </div>
      <p>All of it is stored in this browser and goes nowhere else. You can <RouterLink to="/account#data">download it or delete it</RouterLink> at any time.</p>
    </section>
    <section class="prose">
      <h2>What we don't do</h2>
      <ul>
        <li>No cookies, no advertising and no counting of visitors.</li>
        <li>No files from other sites. The browser gets everything from this address and is told to refuse the rest.</li>
        <li>No emails, and no account outside your browser.</li>
      </ul>
    </section>
    <section class="prose">
      <h2>What the host sees</h2>
      <p>The site runs on the servers of Vercel. Like any web server, they see the internet address of a visitor and the files the browser asks for, and keep that for a short time to protect the service. Read their <a href="https://vercel.com/legal/privacy-policy">privacy notice</a> for details.</p>
    </section>
  </TextPage>
</template>
