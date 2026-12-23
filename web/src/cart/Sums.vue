<script setup lang="ts">
// The sums of a cart or of an order.
import { money } from "../shop/format";

defineProps<{ sums: { list_total: number; subtotal: number; promo: { code: string; amount: number } | null; delivery_price: number; total: number }; delivery: string }>();
</script>

<template>
  <dl class="sums num">
    <div><dt>Products</dt><dd>{{ money(sums.list_total) }}</dd></div>
    <div v-if="sums.list_total > sums.subtotal" class="less"><dt>Lower prices</dt><dd>−{{ money(sums.list_total - sums.subtotal) }}</dd></div>
    <div v-if="sums.promo?.amount" class="less"><dt>Code {{ sums.promo.code }}</dt><dd>−{{ money(sums.promo.amount) }}</dd></div>
    <div><dt>{{ delivery }}</dt><dd>{{ sums.delivery_price ? money(sums.delivery_price) : "Free" }}</dd></div>
    <div class="total"><dt>Total</dt><dd>{{ money(sums.total) }}</dd></div>
  </dl>
</template>

<style scoped>
.sums { display: grid; gap: 0.375rem; }
.sums > div { display: flex; justify-content: space-between; gap: 1rem; }
dd { margin: 0; font-weight: 650; }
.less { color: var(--bad); }
.total { margin-top: 0.5rem; padding-top: 0.75rem; border-top: 2px solid var(--ink); font-size: var(--t-5); font-weight: 800; }
.total dd { font-weight: 800; }
</style>
