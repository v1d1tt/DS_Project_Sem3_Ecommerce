<script setup lang="ts">
// Up to four products side by side: drawn at one scale, then every fact in one table.
import { computed, reactive, ref, watch } from "vue";
import CardRow from "../parts/CardRow.vue";
import Icon from "../parts/Icon.vue";
import PageHead from "../parts/PageHead.vue";
import Photo from "../parts/Photo.vue";
import Price from "../parts/Price.vue";
import Stars from "../parts/Stars.vue";
import type { Card } from "../engine/types";
import { deliveryOf } from "../product/facts";
import { useBox } from "../product/useBox";
import { classOf, department, type StandingRow } from "../shop/catalogue";
import { length, longest, money, plural, rich, weight } from "../shop/format";
import { loadDetail, type ProductDetail } from "../shop/product";
import { act, say } from "../shop/say";
import { floor, placed, scaleFor } from "../shop/shelf";
import { shop } from "../shop/store";

const cards = computed(() => shop.value?.compare ?? []);
const details = reactive(new Map<number, ProductDetail>());
watch(cards, async (now) => {
  for (const c of now) {
    if (details.has(c.item)) continue;
    try { details.set(c.item, await loadDetail(c.slug)); } catch (error) { say((error as Error).message, undefined, "bad"); return; }
  }
}, { immediate: true });

// One scale for all pictures: as large as the narrowest column and the height of the row allow.
const table = ref<HTMLElement>();
const box = useBox(table);
const things = computed(() => cards.value.map(placed));
const column = computed(() => Math.max(140, (box.w || 1000) / Math.max(2, cards.value.length)));
const px = computed(() => scaleFor(things.value, column.value - 32, box.w < 620 ? 220 : 340));
/** Every column has a picture of this height, so all things stand on one floor. */
const tallest = computed(() => Math.max(...things.value.map((t) => (t.wide * px.value * t.photo.h) / t.photo.w)));

interface Row { name: string; cells: (string | null)[]; /** Lengths in mm, drawn as rods. */ mm?: number[] }
const line = (name: string, of: (c: Card, d: ProductDetail | undefined) => string | null | undefined): Row => ({ name, cells: cards.value.map((c) => of(c, details.get(c.item)) || null) });
const side = (name: string, key: "w" | "d" | "h"): Row => ({ name, cells: cards.value.map((c) => length(c.size[key])), mm: cards.value.map((c) => c.size[key]) });
/** Facts that only one product has share the row 'Also', so the table has few empty cells. */
const rows = computed<Row[]>(() => {
  const all = cards.value.flatMap((c) => details.get(c.item)?.specs.map((s) => s.name) ?? []);
  const specs = [...new Set(all)].filter((name) => all.filter((n) => n === name).length > 1);
  return [
    side("Width", "w"), side("Depth", "d"), side("Height", "h"),
    line("Weight", (c) => (c.size.g ? weight(c.size.g) : null)),
    line("Material", (_, d) => d?.materials.join(", ")),
    ...specs.map((name) => line(name, (_, d) => { const s = d?.specs.find((x) => x.name === name); return s && rich(s.value); })),
    line("Also", (_, d) => d?.specs.filter((s) => !specs.includes(s.name)).map((s) => `${s.name}: ${rich(s.value)}`).join(". ")),
    line("Colours", (c) => c.colours.map((x) => x.name).join(", ")),
    line("Maker", (c) => c.maker),
    line("Delivery", (c) => { const d = deliveryOf(c.size, c.price); return `${d.option.name}, ${d.free ? "free" : money(d.option.price)}`; }),
  ];
});
const differs = (r: Row) => new Set(r.cells).size > 1;
/** The head has the colour of the largest product. Without products it is white, and some furniture shows what the page does. */
const rod = computed(() => (cards.value.length ? Math.max(...cards.value.map((c) => c.size_class)) : undefined));
/** What the shopper looked at and can still add. */
const recent = computed(() => shop.value?.recent.filter((r) => !cards.value.some((c) => c.item === r.item)) ?? []);
const example = department("furniture")!.row;
/** Two of them, large enough for a phone. */
const [first, second] = example.items.slice(1, 3) as [StandingRow["items"][number], StandingRow["items"][number]];
const examplePair: StandingRow = { w: second.x + second.w - first.x, h: example.h, items: [first, second].map((i) => ({ ...i, x: i.x - first.x })) };
const only = ref(false);
const shown = computed(() => (only.value ? rows.value.filter(differs) : rows.value));
/** The longest value of the three sides, so that all rods share one scale. */
const longestSide = computed(() => Math.max(1, ...rows.value.flatMap((r) => r.mm ?? [])));
const remove = (c: Card) => act({ type: "compare", item: c.item, on: false }, `${c.name} is out of the comparison.`, { type: "compare", item: c.item, on: true });
</script>

<template>
  <div>
    <PageHead v-if="shop && cards.length < 2" :rod="rod" :title="cards.length ? 'Pick one more' : 'Nothing to compare yet'" :line="cards.length ? `${cards[0]!.name} waits for company. Press Compare on a second product.` : 'Choose two to four products and press Compare on each. Here you see them at one scale, with their sizes, prices and materials side by side.'" :row="cards.length ? floor(things, 1, 1) : example" :pair="cards.length ? undefined : examplePair">
      <p class="start"><RouterLink class="btn" :to="cards.length ? `/d/${cards[0]!.department}/${cards[0]!.category}` : '/search'">{{ cards.length ? "Find a second one" : "Browse all products" }}</RouterLink></p>
    </PageHead>
    <PageHead v-else :rod="rod" title="Compare" low :line="cards.length ? `${plural(cards.length, 'product')} at one scale. The longest side is ${length(Math.max(...cards.map((c) => longest(c.size))))}.` : undefined" />

    <div ref="table" class="wrap">
      <template v-if="cards.length > 1">
        <label class="only"><input v-model="only" type="checkbox" /> Show only what is different</label>
        <div class="scroll" tabindex="0" role="region" aria-label="Comparison">
          <table :class="`of-${cards.length}`">
            <thead>
              <tr>
                <th scope="col" class="side"><span class="hide">Fact</span></th>
                <th v-for="t in things" :key="t.card.item" scope="col">
                  <div class="col">
                    <RouterLink :to="`/p/${t.card.slug}`" tabindex="-1" aria-hidden="true" class="pic" :class="`rod-${t.card.size_class}`" :style="{ height: `${tallest}px` }"><Photo :photo="t.photo" alt="" sizes="(max-width: 40rem) 44vw, 22vw" :style="{ width: `${t.wide * px}px` }" /></RouterLink>
                    <RouterLink :to="`/p/${t.card.slug}`" class="name tap">{{ t.card.name }}</RouterLink>
                    <Price :price="t.card.price" :was="t.card.was" :from="t.card.price_from" />
                    <Stars :rating="t.card.rating" :count="t.card.reviews" />
                    <button type="button" class="link small" :aria-label="`Remove ${t.card.name}`" @click="remove(t.card)"><Icon name="close" :size="16" />Remove</button>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in shown" :key="r.name" :class="{ same: !differs(r) }">
                <th scope="row" class="side">{{ r.name }}</th>
                <td v-for="(cell, i) in r.cells" :key="i" :class="{ num: r.mm }">
                  <svg v-if="r.mm" class="rod" :class="`rod-${classOf(r.mm[i]!)}`" width="100%" height="10" aria-hidden="true"><rect :width="`${(r.mm[i]! / longestSide) * 100}%`" height="10" rx="1.5" /></svg>
                  <template v-if="cell">{{ cell }}</template><span v-else class="soft"><span aria-hidden="true">–</span><span class="hide">Not given</span></span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="end"><button type="button" class="btn line" @click="act({ type: 'no-compare' }, 'The comparison is empty.')">Clear the comparison</button></p>
      </template>
      <CardRow v-else-if="recent.length" class="recent" title="You looked at" :cards="recent" />
    </div>
  </div>
</template>

<style scoped>
.start { margin-top: 1.25rem; }
.recent { margin-top: clamp(2.5rem, 5vw, 4rem); }
.only { display: inline-flex; align-items: center; gap: 0.625rem; margin-top: 1.75rem; font-weight: 650; min-height: var(--tap); }
.only input { width: 1.25rem; height: 1.25rem; }
.scroll { overflow-x: auto; margin-inline: calc(var(--side) * -1); padding-inline: var(--side); }
table { width: 100%; table-layout: fixed; }
th, td { text-align: left; vertical-align: top; font-weight: inherit; padding: 0.875rem 1rem 0.875rem 0; }
.side { width: 9rem; }
thead th { padding-bottom: 1.5rem; }
.col { display: grid; gap: 0.375rem; justify-items: start; }
.pic { box-sizing: content-box; width: calc(100% - 1rem); display: flex; align-items: flex-end; justify-content: center; border-bottom: 5px solid var(--rod); padding: 1rem 0.5rem 0; }
.name { display: block; font-weight: 700; font-size: var(--t-4); line-height: 1.25; text-decoration: none; }
.name:hover { text-decoration: underline; }
thead .link { display: inline-flex; align-items: center; gap: 0.25rem; }
tbody tr { border-top: 1px solid var(--line); }
tbody th { font-weight: 700; }
.num { font-weight: 700; }
.rod { margin: 0.375rem 0 0.375rem; }
.rod rect { fill: var(--rod); }
.rod-1 rect { stroke: var(--deep); }
.same td { color: var(--soft); }
.end { margin-top: 2rem; }
@media (max-width: 48rem) {
  /* The name of a fact stands above its values, so the columns get the whole width. */
  table, thead, tbody { display: block; }
  tr { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(8.75rem, 1fr); grid-template-rows: auto auto; }
  .side { grid-column: 1 / -1; grid-row: 1; width: auto; padding-bottom: 0; position: sticky; left: 0; justify-self: start; }
  td, thead th:not(.side) { grid-row: 2; padding-top: 0.25rem; min-width: 0; overflow-wrap: anywhere; }
  thead .side { display: none; }
}
</style>
