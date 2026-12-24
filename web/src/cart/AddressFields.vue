<script setup lang="ts">
// The fields for who gets an order. They write into the address that this device keeps.
import { computed, nextTick, reactive, ref } from "vue";
import { COUNTRIES, homeCountry, problemsOf, type Field } from "./address";
import { buyer, onPrefs } from "../shop/prefs";

const opened = ref(false);
const second = computed(() => opened.value || Boolean(buyer.value.line2));
/** A field shows its problem after the visitor left it, or after check(). */
const seen = reactive(new Set<Field>());
const problems = computed(() => problemsOf(buyer.value));
const shown = (field: Field) => (seen.has(field) ? problems.value[field] : undefined);
onPrefs(() => { buyer.value.country ||= homeCountry(); });

const FIELDS: { id: Field; name: string; auto: string; type?: string; optional?: boolean; half?: boolean }[] = [
  { id: "email", name: "Email", auto: "email", type: "email" },
  { id: "name", name: "Full name", auto: "name" },
  { id: "line1", name: "Street and house number", auto: "address-line1" },
  { id: "line2", name: "Flat, floor or company", auto: "address-line2", optional: true },
  { id: "postcode", name: "Postcode", auto: "postal-code", half: true },
  { id: "city", name: "City", auto: "address-level2", half: true },
  { id: "region", name: "State or region", auto: "address-level1", optional: true, half: true },
];

/** Shows every problem and goes to the first one. True when there is none. */
async function check(): Promise<boolean> {
  for (const field of Object.keys(buyer.value) as Field[]) seen.add(field);
  const first = Object.keys(problems.value)[0];
  if (!first) return true;
  await nextTick();
  document.getElementById(`f-${first}`)?.focus();
  return false;
}
defineExpose({ check, reset: () => seen.clear() });
</script>

<template>
  <div class="fields">
    <template v-for="f in FIELDS" :key="f.id">
      <div v-if="f.id !== 'line2' || second" class="field" :class="{ half: f.half }">
        <label :for="`f-${f.id}`">{{ f.name }}<span v-if="f.optional" class="soft"> (optional)</span></label>
        <input :id="`f-${f.id}`" v-model="buyer[f.id]" class="input" :type="f.type ?? 'text'" :autocomplete="f.auto" :maxlength="f.id === 'email' ? 254 : 100" :aria-invalid="shown(f.id) ? true : undefined" :aria-describedby="shown(f.id) ? `e-${f.id}` : undefined" @blur="buyer[f.id] && seen.add(f.id)" />
        <p v-if="shown(f.id)" :id="`e-${f.id}`" class="wrong">{{ shown(f.id) }}</p>
      </div>
      <p v-else class="add"><button type="button" class="link" @click="opened = true">Add flat, floor or company</button></p>
    </template>
    <div class="field half">
      <label for="f-country">Country</label>
      <select id="f-country" v-model="buyer.country" class="input" autocomplete="country" :aria-invalid="shown('country') ? true : undefined" :aria-describedby="shown('country') ? 'e-country' : undefined">
        <option value="" disabled>Choose a country</option>
        <option v-for="c in COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option>
      </select>
      <p v-if="shown('country')" id="e-country" class="wrong">{{ shown("country") }}</p>
    </div>
  </div>
</template>

<style scoped>
.fields { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; align-items: start; }
.field, .add { grid-column: 1 / -1; }
.half { grid-column: auto; }
.add { margin-top: -0.375rem; font-size: var(--t-2); }
</style>
