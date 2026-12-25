<script setup lang="ts">
// Answers about delivery, returns, sizes and codes. The numbers come from the shop file.
import TextPage from "../parts/TextPage.vue";
import { store } from "../shop/catalogue";
import { length, money, weight } from "../shop/format";
import { shoeSizes } from "../shop/shoes";

const PARTS = [
  { id: "delivery", name: "Delivery" }, { id: "orders", name: "Orders" }, { id: "returns", name: "Returns" }, { id: "space", name: "Measure your space" },
  { id: "shoe-sizes", name: "Shoe sizes" }, { id: "codes", name: "Promo codes" }, { id: "contact", name: "Contact" },
];
const { large, options } = store.delivery;
const adults = shoeSizes(36, 46);
const kids = shoeSizes(28, 34);
const half = (n: number) => `${Math.floor(n)}${n % 1 ? "½" : ""}`;
</script>

<template>
  <TextPage title="Help" line="Delivery, returns, sizes and promo codes." :parts="PARTS">
    <section id="delivery" class="prose">
      <h2>Delivery</h2>
      <p>Your cart shows the options for your order. Days are working days, Monday to Friday. New Year's Day, Memorial Day, July 4, Labor Day, Thanksgiving and Christmas Day do not count.</p>
      <div class="table full">
        <table>
          <thead><tr><th scope="col">Option</th><th scope="col">Days</th><th scope="col">Price</th><th scope="col">Free from</th></tr></thead>
          <tbody><tr v-for="o in options" :key="o.id"><th scope="row">{{ o.name }}</th><td class="num">{{ o.days[0] }} to {{ o.days[1] }}</td><td class="num">{{ money(o.price) }}</td><td class="num">{{ o.freeFrom === null ? "Never" : money(o.freeFrom) }}</td></tr></tbody>
        </table>
      </div>
      <p>Two people carry large and heavy items into the room you choose. That covers anything over {{ weight(large.g) }}, and anything of {{ weight(large.side_g) }} or more that is over {{ length(large.side) }} long and {{ length(large.middle) }} wide. If one item in your cart is large, everything arrives with it in one trip.</p>
    </section>

    <section id="orders" class="prose">
      <h2>Orders</h2>
      <p>Open <RouterLink to="/orders">your orders</RouterLink> to track a parcel. You can cancel an order until it ships. After that, wait for it to arrive and return it.</p>
      <p>Orders are kept in the browser you used. On another device, or after you clear the data of this site, the list is empty. The orders of an account show when you <RouterLink to="/sign-in">sign in</RouterLink>.</p>
    </section>

    <section id="returns" class="prose">
      <h2>Returns</h2>
      <p>You have {{ store.returnsDays }} days from delivery. Open the order and press Return items. A real store would then email you a label, and refund you when the parcel arrives.</p>
    </section>

    <section id="space" class="prose">
      <h2>Measure your space</h2>
      <ol>
        <li>Width: measure along the wall, close to the floor. Skirting boards and pipes take up room there.</li>
        <li>Depth: measure from the wall into the room. Leave {{ length(600) }} free to walk past.</li>
        <li>Height: measure up to whatever is above, such as a window sill or a sloping ceiling.</li>
        <li>For large items, measure the way in too: the narrowest door, the lift and the turn on the stairs. A sofa gets through a door if its height or its depth is less than the width of the door.</li>
      </ol>
      <p>Then enter the three numbers in <RouterLink to="/fit">Will it fit?</RouterLink> to see what fits, drawn to scale.</p>
    </section>

    <section id="shoe-sizes" class="prose">
      <h2>Shoe sizes</h2>
      <p>Stand on a sheet of paper with your heel against a wall. Mark your longest toe and measure from the wall to the mark. Measure both feet in the evening and use the longer one.</p>
      <h3>Women and men</h3>
      <div class="table full">
        <table class="num">
          <thead><tr><th scope="col">Foot</th><th scope="col">EU</th><th scope="col">UK</th><th scope="col">US women</th><th scope="col">US men</th></tr></thead>
          <tbody><tr v-for="s in adults" :key="s.eu"><td>{{ length(s.foot) }}</td><th scope="row">{{ s.eu }}</th><td>{{ half(s.uk) }}</td><td>{{ half(s.uk + 2) }}</td><td>{{ half(s.uk + 1) }}</td></tr></tbody>
        </table>
      </div>
      <h3>Kids</h3>
      <div class="table full">
        <table class="num">
          <thead><tr><th scope="col">Foot</th><th scope="col">EU</th><th scope="col">UK</th><th scope="col">US</th></tr></thead>
          <tbody><tr v-for="s in kids" :key="s.eu"><td>{{ length(s.foot) }}</td><th scope="row">{{ s.eu }}</th><td>{{ half(s.uk) }}</td><td>{{ half(s.uk >= 13 ? s.uk - 12 : s.uk + 1) }}</td></tr></tbody>
        </table>
      </div>
      <p class="soft">Sizes vary a little between makers. The length of your foot is the safest guide.</p>
    </section>

    <section id="codes" class="prose">
      <h2>Promo codes</h2>
      <p>Enter one of these in your cart. Each order takes one code.</p>
      <ul><li v-for="p in store.promos" :key="p.code"><strong>{{ p.code }}</strong>: {{ p.text }}</li></ul>
    </section>

    <section id="contact" class="prose">
      <h2>Contact</h2>
      <p>This is a demo store, so there is nobody to call. If something doesn't work, <a href="https://github.com/v1d1tt/DS_Project_Sem3_Ecommerce/issues">open an issue in the source code</a>.</p>
    </section>
  </TextPage>
</template>
