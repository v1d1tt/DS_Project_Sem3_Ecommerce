<script setup lang="ts">
import DepartmentWall from "../home/DepartmentWall.vue";
import FitBand from "../home/FitBand.vue";
import LineUp from "../home/LineUp.vue";
import Rooms from "../home/Rooms.vue";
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
    <div class="wrap block"><CardRow title="Lower prices this week" :cards="page.deals" to="/deals" more="See all deals" /></div>
    <Rooms />
    <div class="wrap block"><CardRow title="New in" :cards="page.fresh" to="/new" more="See all new products" /></div>
  </div>
</template>

<style scoped>
.block { margin-top: clamp(3rem, 6vw, 5rem); }
</style>
