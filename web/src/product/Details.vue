<script setup lang="ts">
// Text, measures and material of a product. Each measure has its rod, all at one scale.
import { computed } from "vue";
import type { DetailSize, ProductDetail } from "../shop/product";
import type { Card } from "../engine/types";
import { classOf } from "../shop/catalogue";
import { itemNumber, length, rich, weight } from "../shop/format";

const { card, detail, size } = defineProps<{ card: Card; detail: ProductDetail; size: DetailSize | null }>();
const real = computed(() => size ?? detail.size);
const first = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const rows = computed(() => [{ name: "Width", mm: real.value.w }, { name: "Depth", mm: real.value.d }, { name: "Height", mm: real.value.h }, ...detail.measures]);
const most = computed(() => Math.max(...rows.value.map((r) => r.mm)));
const MATERIALS: Record<string, string> = { mdf: "MDF", pu: "PU" };
const materials = computed(() => detail.materials.map((m) => MATERIALS[m] ?? m).join(", "));
</script>

<template>
  <div class="details">
    <section aria-labelledby="about">
      <h2 id="about">Description</h2>
      <p class="text">{{ rich(detail.description) }}</p>
      <ul class="points"><li v-for="h in detail.highlights" :key="h">{{ rich(h) }}</li></ul>
    </section>

    <section aria-labelledby="measures">
      <h2 id="measures">Dimensions</h2>
      <table class="rods">
        <tbody>
          <tr v-for="r in rows" :key="r.name" :class="`rod-${classOf(r.mm)}`">
            <th scope="row">{{ first(r.name) }}</th>
            <td class="bar"><svg width="100%" height="14" aria-hidden="true"><rect :width="`${Math.max(1, (r.mm / most) * 100)}%`" height="14" rx="2" /></svg></td>
            <td class="num">{{ length(r.mm) }}</td>
          </tr>
          <tr v-if="real.g"><th scope="row">Weight</th><td></td><td class="num">{{ weight(real.g) }}</td></tr>
        </tbody>
      </table>
      <p v-if="detail.size_from === 'photo'" class="hint">The maker doesn't list every dimension. We estimated the missing ones from the photo, so they may be slightly off.</p>
      <p v-if="detail.scale" class="hint">Measured on the outside, in a medium size.</p>
    </section>

    <section aria-labelledby="facts">
      <h2 id="facts">Details</h2>
      <dl>
        <div><dt>Material</dt><dd>{{ first(materials) }}</dd></div>
        <div v-for="s in detail.specs" :key="s.name"><dt>{{ s.name }}</dt><dd>{{ rich(s.value) }}</dd></div>
        <div v-if="detail.care"><dt>Care</dt><dd>{{ rich(detail.care) }}</dd></div>
        <div><dt>Maker</dt><dd>{{ card.maker }}</dd></div>
        <div><dt>Item number</dt><dd class="num">{{ itemNumber(card.item) }}</dd></div>
      </dl>
    </section>
  </div>
</template>

<style scoped>
.details { display: grid; gap: 2.75rem; }
h2 { margin-bottom: 0.875rem; }
.text { max-width: 68ch; font-size: var(--t-4); }
.points { display: grid; gap: 0.375rem; margin-top: 1rem; max-width: 68ch; }
.points li { position: relative; padding-left: 1.5rem; }
.points li::before { content: ""; position: absolute; left: 0; top: 0.5rem; width: 0.875rem; height: 0.5rem; border-radius: 1.5px; background: var(--rod); }
.rods { width: 100%; }
.rods th { width: 9rem; text-align: left; font-weight: 650; }
.rods td, .rods th { padding: 0.4rem 0; }
.rods td:last-child { width: 6rem; text-align: right; font-weight: 700; white-space: nowrap; }
.bar { padding-inline: 0.75rem !important; }
.bar rect { fill: var(--rod); }
.rod-1 rect { stroke: var(--deep); }
.hint { margin-top: 0.75rem; max-width: 60ch; }
dl > div { display: grid; grid-template-columns: 9rem 1fr; gap: 0.75rem; padding: 0.625rem 0; border-top: 1px solid var(--line); }
dl > div:last-child { border-bottom: 1px solid var(--line); }
dt { font-weight: 650; }
dd { margin: 0; }
@media (max-width: 40rem) { .rods th, dl > div { font-size: var(--t-2); } .rods th { width: 6.5rem; } dl > div { grid-template-columns: 6.5rem 1fr; } }
</style>
