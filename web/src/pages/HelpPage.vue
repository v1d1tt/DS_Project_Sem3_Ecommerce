<script setup lang="ts">
// Answers about delivery, returns, sizes and codes. The numbers come from the shop file.
import TextPage from "../parts/TextPage.vue";
import { store } from "../shop/catalogue";
import { length, money, weight } from "../shop/format";
import { shoeSizes } from "../shop/shoes";

const PARTS = [
  { id: "delivery", name: "Delivery" }, { id: "orders", name: "Orders" }, { id: "returns", name: "Returns" }, { id: "space", name: "Measure your space" },
  { id: "shoe-sizes", name: "Shoe sizes" }, { id: "codes", name: "Codes" }, { id: "contact", name: "Contact" },
];
const { large, options } = store.delivery;
const adults = shoeSizes(36, 46);
const kids = shoeSizes(28, 34);
const half = (n: number) => `${Math.floor(n)}${n % 1 ? "½" : ""}`;
</script>

<template>
  <TextPage title="Help" line="Short answers. The numbers are the same as in the cart." :parts="PARTS">
    <section id="delivery" class="prose">
      <h2>Delivery</h2>
      <p>The cart shows the ways that are possible and the days for each one. Days are working days, Monday to Friday.</p>
      <div class="table full">
        <table>
          <thead><tr><th scope="col">Way</th><th scope="col">Days</th><th scope="col">Price</th><th scope="col">Free from</th></tr></thead>
          <tbody><tr v-for="o in options" :key="o.id"><th scope="row">{{ o.name }}</th><td class="num">{{ o.days[0] }} to {{ o.days[1] }}</td><td class="num">{{ money(o.price) }}</td><td class="num">{{ o.freeFrom === null ? "Never" : money(o.freeFrom) }}</td></tr></tbody>
        </table>
      </div>
      <p>Two people bring large and heavy things to the room you choose. That is each thing over {{ weight(large.g) }}. It is also each thing of {{ weight(large.side_g) }} or more that has one side over {{ length(large.side) }} and another over {{ length(large.middle) }}. If we do not know the weight of such a thing, two people bring it when it is over {{ length(large.thick) }} thick. When one thing in the cart is large, everything comes with it in one trip.</p>
    </section>

    <section id="orders" class="prose">
      <h2>Orders</h2>
      <p>Open <RouterLink to="/orders">your orders</RouterLink> to see where a parcel is. You can cancel an order until we send it. After that, wait for the delivery and send it back.</p>
      <p>Orders stay in the browser that placed them. On another phone or computer, or after you delete the data of this site, the list is empty.</p>
    </section>

    <section id="returns" class="prose">
      <h2>Returns</h2>
      <p>You have {{ store.returnsDays }} days after the delivery. Open the order and press Send it back. In a real store you then get a label by email, and the money comes back when the parcel arrives.</p>
    </section>

    <section id="space" class="prose">
      <h2>Measure your space</h2>
      <ol>
        <li>Width: measure along the wall, near the floor. Skirting boards and pipes take room there.</li>
        <li>Depth: measure from the wall into the room. Leave {{ length(600) }} free to walk past.</li>
        <li>Height: measure up to the next thing above, for example a window sill or a slope.</li>
        <li>For large things, measure the way in too: the narrowest door, the lift and the turn in the stairs. A sofa goes through a door when its height or its depth is smaller than the door is wide.</li>
      </ol>
      <p>Then type the three numbers on <RouterLink to="/fit">Will it fit?</RouterLink> We show what goes in and draw it at one scale.</p>
    </section>

    <section id="shoe-sizes" class="prose">
      <h2>Shoe sizes</h2>
      <p>Stand on a sheet of paper with your heel at a wall. Mark the longest toe and measure from the wall to the mark. Do it for both feet in the evening, and use the longer one.</p>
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
      <p class="soft">Makers cut a little differently. The length of the foot is the safest number.</p>
    </section>

    <section id="codes" class="prose">
      <h2>Codes</h2>
      <p>These codes work in the cart, one for each order:</p>
      <ul><li v-for="p in store.promos" :key="p.code"><strong>{{ p.code }}</strong>: {{ p.text }}</li></ul>
    </section>

    <section id="contact" class="prose">
      <h2>Contact</h2>
      <p>This is a demonstration store, so nobody sits at a phone. If something on the site does not work, <a href="https://github.com/v1d1tt/DS_Project_Sem3_Ecommerce/issues">open an issue in the source code</a>.</p>
    </section>
  </TextPage>
</template>
