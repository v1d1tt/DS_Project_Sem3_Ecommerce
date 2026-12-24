<script setup lang="ts">
// A field for a code. The store shows its codes, because this is a demonstration.
import { ref } from "vue";
import Icon from "../parts/Icon.vue";
import type { Cart } from "../engine/types";
import { store } from "../shop/catalogue";
import { act } from "../shop/say";
import { apply } from "../shop/store";

defineProps<{ cart: Cart }>();
const code = ref("");
const problem = ref("");
async function use(text = code.value) {
  problem.value = "";
  try {
    await apply({ type: "promo", code: text });
    code.value = "";
  } catch (error) { problem.value = (error as Error).message; }
}
</script>

<template>
  <div class="promo">
    <div v-if="cart.promo" class="used">
      <Icon name="tag" :size="20" />
      <p><strong>{{ cart.promo.code }}</strong> {{ cart.promo.text }}</p>
      <button type="button" class="link" @click="act({ type: 'no-promo' }, 'The code was removed.', 'undo')">Remove</button>
      <p v-if="cart.promo_problem" class="wrong why">{{ cart.promo_problem }}</p>
    </div>
    <details v-else :open="Boolean(problem || cart.promo_problem)">
      <summary><Icon name="tag" :size="20" /><span class="link">Add a promo code</span></summary>
      <form novalidate @submit.prevent="use()">
        <input v-model="code" class="input" aria-label="Promo code" autocomplete="off" autocapitalize="characters" spellcheck="false" :aria-invalid="problem ? true : undefined" />
        <button type="submit" class="btn line">Apply</button>
      </form>
      <p v-if="problem || cart.promo_problem" class="wrong" role="alert">{{ problem || cart.promo_problem }}</p>
      <ul class="known">
        <li v-for="p in store.promos" :key="p.code"><button type="button" class="link" @click="use(p.code)">{{ p.code }}</button> {{ p.text }}</li>
      </ul>
    </details>
  </div>
</template>

<style scoped>
summary { display: inline-flex; align-items: center; gap: 0.5rem; list-style: none; min-height: var(--tap-row); }
summary::-webkit-details-marker { display: none; }
form { display: grid; grid-template-columns: 1fr auto; gap: 0.5rem; margin-top: 0.5rem; }
.input { text-transform: uppercase; }
.wrong { margin-top: 0.375rem; }
.known { margin-top: 0.625rem; font-size: var(--t-2); }
.used { display: grid; grid-template-columns: auto 1fr auto; gap: 0 0.625rem; align-items: center; padding: 0.625rem 0.75rem; background: var(--wash-3); border-radius: var(--r); font-size: var(--t-2); }
.why { grid-column: 2 / -1; }
</style>
