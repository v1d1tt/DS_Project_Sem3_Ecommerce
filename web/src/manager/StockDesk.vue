<script setup lang="ts">
// What runs out first, and how many to order so that the shelf holds for six weeks.
import { computed, reactive, ref, shallowRef, watch } from "vue";
import type { Card, Desk } from "../engine/types";
import PageHead from "../parts/PageHead.vue";
import Photo from "../parts/Photo.vue";
import { plural } from "../shop/format";
import { act } from "../shop/say";
import { floor, shown } from "../shop/shelf";
import { engine } from "../shop/store";
import PriceDesk from "./PriceDesk.vue";
import { desk } from "./desk";

type Low = Desk["low"][number];
const WEEKS = 6;
/** The list holds still while someone works on it. Only its numbers change. */
const rows = shallowRef<Low[]>([]);
const now = reactive(new Map<string, number>());
const counts = computed(() => desk.value!.counts);
const all = ref(false);
watch(desk, async (d) => {
  if (!d) return;
  if (!rows.value.length) rows.value = d.low;
  const e = await engine();
  for (const item of new Set(rows.value.map((r) => r.item))) for (const c of await e.choices(item)) now.set(c.sku, c.left);
}, { immediate: true });

const left = (r: Low) => now.get(r.sku) ?? r.stock;
const days = (r: Low) => (r.sold_30 ? Math.floor((left(r) * 30) / r.sold_30) : null);
const more = (r: Low) => Math.max(5, Math.ceil(((r.sold_30 * WEEKS * 7) / 30 - left(r)) / 5) * 5);
const enough = (r: Low) => left(r) > r.stock && (days(r) ?? 99) >= WEEKS * 7 - 7;
const order = (r: Low) => { const n = more(r); return act({ type: "stock", sku: r.sku, count: left(r) + n }, `${n} more on the shelf: ${r.name}, ${r.variant}.`, { type: "stock", sku: r.sku, count: left(r) }); };

/** What is sold out now stands in the head, in the colour that is sold out. */
const out = computed(() => rows.value.filter((r) => left(r) === 0).slice(0, 12));
const cards = shallowRef(new Map<number, Card>());
watch(rows, async (list) => { cards.value = new Map((await (await engine()).cards([...new Set(list.map((r) => r.item))])).map((c) => [c.item, c])); }, { immediate: true });
const gone = computed(() => out.value.flatMap((r) => { const card = cards.value.get(r.item); return card ? [{ card, ...shown(r.photo, card.size) }] : []; }));
const rod = computed(() => Math.max(6, ...gone.value.slice(0, 6).map((g) => g.card.size_class)));
</script>

<template>
  <div>
    <PageHead :rod="rod" :title="counts.sold_out ? `${counts.sold_out} sold out` : 'Every shelf is full'" :line="counts.soon ? `${counts.soon} more run out in the next two weeks.` : 'Nothing runs out in the next two weeks.'" low :row="floor(gone, 6, 4.4)" :pair="floor(gone, 2, 1.7)" />
    <div class="wrap stock">
      <section aria-labelledby="low">
        <h2 id="low">What runs out first</h2>
        <p class="soft">Shoppers see each change at once. The buttons order enough for {{ WEEKS }} weeks.</p>
        <table>
          <thead><tr><th scope="col">Product</th><th scope="col">Sold in 30 days</th><th scope="col">In stock</th><th scope="col">Lasts</th><th scope="col"><span class="hide">Order</span></th></tr></thead>
          <tbody>
            <tr v-for="r in all ? rows : rows.slice(0, 8)" :key="r.sku">
              <th scope="row"><span class="pic"><Photo :photo="r.photo" alt="" sizes="56px" /></span><span><RouterLink :to="`/p/${r.slug}`" class="tap">{{ r.name }}</RouterLink><span class="soft small">{{ r.variant }}</span></span></th>
              <td class="num" data-name="Sold in 30 days">{{ r.sold_30 }}</td>
              <td class="num" data-name="In stock">{{ left(r) }}</td>
              <td class="lasts" data-name="Lasts">
                <svg width="100%" height="12" aria-hidden="true"><rect class="ground" width="100%" height="12" rx="2" /><rect :width="`${Math.min(1, (days(r) ?? 99) / (WEEKS * 7)) * 100}%`" height="12" rx="2" /></svg>
                <span class="num" :class="{ wrong: !left(r) }">{{ left(r) === 0 ? "Sold out" : days(r) === null ? "Does not sell" : plural(days(r)!, "day") }}</span>
              </td>
              <td class="do"><span v-if="enough(r)" class="done">Ordered</span><button v-else type="button" class="btn line slim num" :aria-label="`Order ${more(r)} more: ${r.name}, ${r.variant}`" @click="order(r)">Order {{ more(r) }} more</button></td>
            </tr>
          </tbody>
        </table>
        <button v-if="rows.length > 8" type="button" class="link" @click="all = !all">{{ all ? "Show fewer" : `Show all ${rows.length}` }}</button>
      </section>
      <PriceDesk />
    </div>
  </div>
</template>

<style scoped>
.stock { display: grid; gap: clamp(3rem, 6vw, 5rem); margin-top: 2.5rem; }
table { width: 100%; margin: 1.25rem 0 0.75rem; }
th, td { text-align: left; padding: 0.625rem 1.25rem 0.625rem 0; border-top: 1px solid var(--line); }
thead th { border: 0; font-size: var(--t-2); color: var(--soft); font-weight: 650; }
tbody th { display: flex; align-items: center; gap: 1rem; font-weight: 400; }
tbody th > span:last-child { display: grid; justify-items: start; }
tbody th a { font-weight: 650; text-decoration: none; }
tbody th a:hover { text-decoration: underline; }
.pic { flex: none; width: 3.5rem; height: 3.5rem; padding: 0.375rem; background: var(--ground-2); border-radius: var(--r); }
.pic img { width: 100%; height: 100%; object-fit: contain; }
.lasts { width: 26%; }
.lasts svg { display: inline-block; width: 55%; margin-right: 0.875rem; vertical-align: -1px; }
.lasts rect { fill: var(--ink); transition: width var(--move) var(--out); }
.lasts .ground { fill: var(--ground-2); }
.lasts span { white-space: nowrap; font-weight: 650; }
.do { text-align: right; padding-right: 0; width: 9.5rem; }
.do .btn { width: 9rem; }
.done { display: inline-block; min-height: 2.5rem; padding-top: 0.5rem; color: var(--good); font-weight: 700; }
@media (max-width: 52rem) {
  thead { position: absolute; clip-path: inset(50%); }
  tr { display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem 1rem; padding: 0.875rem 0; border-top: 1px solid var(--line); }
  th, td { border: 0; padding: 0; }
  tbody th, .lasts, .do { grid-column: 1 / -1; width: auto; text-align: left; }
  td[data-name]:not(.lasts)::before { content: attr(data-name) " "; color: var(--soft); font-size: var(--t-2); }
  .do .btn { width: 100%; margin-top: 0.375rem; }
}
</style>
