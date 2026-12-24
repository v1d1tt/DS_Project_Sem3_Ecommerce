<script setup lang="ts">
import { mixed } from "../home/deals";
import DepartmentWall from "../home/DepartmentWall.vue";
import FitBand from "../home/FitBand.vue";
import LineUp from "../home/LineUp.vue";
import Rooms from "../home/Rooms.vue";
import ScaleView from "../list/ScaleView.vue";
import CardRow from "../parts/CardRow.vue";
import type { HomePage } from "../router";
import { usePage } from "../shop/page";
import { shop } from "../shop/store";

const page = usePage<HomePage>();
</script>

<template>
  <div v-if="page">
    <LineUp />
    <div v-if="shop?.recent.length" class="wrap block"><CardRow title="Continue where you stopped" :cards="shop.recent" /></div>
    <DepartmentWall />
    <div class="wrap block"><CardRow title="Best sellers" :cards="page.popular" to="/search?sort=popular" more="See all best sellers" /></div>
    <FitBand :first="page.fit" />
    <section class="wrap block" aria-labelledby="deals">
      <div class="head"><h2 id="deals">Lower prices today</h2><RouterLink to="/deals" class="link">See all deals</RouterLink></div>
      <ScaleView :cards="mixed(page.deals)" one />
    </section>
    <Rooms />
    <div class="wrap block"><CardRow title="New in" :cards="page.fresh" to="/new" more="See all new products" /></div>
  </div>
</template>

<style scoped>
.block { margin-top: clamp(3rem, 6vw, 5rem); }
.head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem 1.25rem; margin-bottom: 1.75rem; }
</style>
