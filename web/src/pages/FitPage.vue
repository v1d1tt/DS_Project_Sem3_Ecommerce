<script setup lang="ts">
// Will it fit? The visitor types a free space, sees what goes in, and puts things side by side in it.
// The address holds the whole plan, so Back takes the last thing out and a link shows the plan to someone else.
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import Icon from "../parts/Icon.vue";
import ProductCard from "../parts/ProductCard.vue";
import SpaceBand from "../parts/SpaceBand.vue";
import SpaceFields from "../parts/SpaceFields.vue";
import type { Card, Space } from "../engine/types";
import type { FitPage } from "../router";
import { departments } from "../shop/catalogue";
import { length, money, plural } from "../shop/format";
import { usePage } from "../shop/page";
import { hasSpace, onPrefs, space as kept } from "../shop/prefs";
import { noFilters, readQuery, writeQuery } from "../shop/query";
import { say } from "../shop/say";
import { apply } from "../shop/store";

const page = usePage<FitPage>();
const route = useRoute();
const router = useRouter();
const picked = computed(() => page.value.picked);
const listing = computed(() => page.value.listing);

const TRY: { name: string; space: Space }[] = [
  { name: "Hallway", space: { w: 1200, d: 350, h: 2100 } },
  { name: "Under a window", space: { w: 1600, d: 500, h: 800 } },
  { name: "Next to the bed", space: { w: 500, d: 450, h: 700 } },
  { name: "On a desk", space: { w: 600, d: 300, h: 500 } },
];

function address(change: { space?: Space; items?: number[]; category?: string[] }) {
  const query = readQuery({});
  query.filters = { ...noFilters(), fits: change.space ?? page.value.space, category: change.category ?? page.value.query.filters.category };
  const items = change.items ?? picked.value.map((c) => c.item);
  return { path: "/fit", query: { ...writeQuery(query), ...(items.length ? { with: items.join(",") } : {}) } };
}
/** The width of the things in the space, in mm. */
const taken = computed(() => picked.value.reduce((sum, c) => sum + c.size.w, 0));
/** The width that is left. Below 0 when a link puts in more than the space holds. */
const rest = computed(() => (page.value.space.w === null ? null : page.value.space.w - taken.value));
const space = computed({
  get: () => page.value.space,
  // Another space can be too small for the things in it, so it starts empty when they do not go in.
  set: (next) => {
    kept.value = next;
    const stays = (next.w === null || taken.value <= next.w) && picked.value.every((c) => c.size.d <= (next.d ?? Infinity) && c.size.h <= (next.h ?? Infinity));
    void router.push(address({ space: next, items: stays ? undefined : [] }));
  },
});
onPrefs(() => { if (!route.query.fits && hasSpace()) void router.replace(address({ space: { ...kept.value } })); });

/** Kinds of things that go in, in the order of the store: furniture first. */
const ORDER = departments.flatMap((d) => d.categories.map((c) => c.id));
const kinds = computed(() => listing.value.facets.find((f) => f.id === "category")?.values.filter((v) => v.count || v.on).sort((a, b) => Number(b.on) - Number(a.on) || ORDER.indexOf(a.id) - ORDER.indexOf(b.id)).slice(0, 12) ?? []);
const toggle = (id: string) => { const now = page.value.query.filters.category; void router.push(address({ category: now.includes(id) ? now.filter((x) => x !== id) : [...now, id] })); };

const put = (card: Card) => { void router.push(address({ items: [...picked.value.map((c) => c.item), card.item] })); scrollTo({ top: 0, behavior: "smooth" }); };
const out = (at: number) => router.push(address({ items: picked.value.filter((_, i) => i !== at).map((c) => c.item) }));
/** The list also has things that go in only when they are turned. The plan stands them with the front to the visitor. */
const turned = (card: Card) => card.size.w > (page.value.left.w ?? Infinity) || card.size.d > (page.value.left.d ?? Infinity);
const sum = computed(() => picked.value.reduce((n, c) => n + c.price, 0));
/** A thing with sizes needs a choice on its own page first. */
const ready = computed(() => picked.value.every((c) => !c.sizes && c.stock !== "out"));
async function buy() {
  try {
    for (const c of picked.value) await apply({ type: "add", sku: `${c.item}-${c.colours[c.colour]!.id}`, qty: 1 });
    say(`${plural(picked.value.length, "item")} from your plan ${picked.value.length === 1 ? "is" : "are"} in your cart.`, undefined, "plain", true);
  } catch (error) { say((error as Error).message, undefined, "bad"); }
}
/** The same things as a list with all filters. */
const all = computed(() => ({ path: "/search", query: writeQuery({ ...page.value.query, page: 1 }) }));
</script>

<template>
  <div data-asks>
    <SpaceBand :space="space" :cards="listing.cards" :picked="picked" aria-labelledby="fit">
      <h1 id="fit">Will it fit?</h1>
      <p>Measure the space you have: along the wall, out into the room, and up to whatever is above.</p>
      <SpaceFields v-model="space" dark />
      <p class="try"><span>Or try</span><button v-for="t in TRY" :key="t.name" type="button" class="link" @click="space = t.space">{{ t.name }}</button></p>
    </SpaceBand>

    <section v-if="picked.length" class="plan" aria-label="Your plan">
      <div class="wrap">
        <ul>
          <li v-for="(c, i) in picked" :key="`${c.item}${i}`" :class="`rod-${c.size_class}`">
            <RouterLink :to="`/p/${c.slug}`">{{ c.name }}</RouterLink><span class="num">{{ length(c.size.w) }}</span>
            <button type="button" :aria-label="`Take ${c.name} out`" @click="out(i)"><Icon name="close" :size="16" /></button>
          </li>
        </ul>
        <p class="rest"><strong v-if="rest !== null" class="num">{{ rest < -1 ? `${length(-rest)} too wide for the space.` : rest < 2 ? "No width left." : `${length(rest)} of width left.` }}</strong> <span class="num">{{ money(sum) }} so far.</span></p>
        <button v-if="ready" type="button" class="btn slim" @click="buy">{{ picked.length === 1 ? "Add to cart" : `Add ${picked.length === 2 ? "both" : `all ${picked.length}`} to cart` }}</button>
      </div>
    </section>

    <div class="wrap">
      <div class="head">
        <h2 aria-live="polite">{{ listing.total ? `${plural(listing.total, "product")} ${listing.total === 1 ? "fits" : "fit"}${picked.length ? " next to that" : ""}` : "Nothing else fits" }}</h2>
        <RouterLink v-if="listing.total > listing.cards.length" class="link" :to="all">See all with filters</RouterLink>
      </div>
      <ul v-if="kinds.length" class="kinds" aria-label="Kinds that fit">
        <li v-for="k in kinds" :key="k.id"><button type="button" :aria-pressed="k.on" @click="toggle(k.id)">{{ k.name }} <span class="num">{{ k.count }}</span></button></li>
      </ul>
      <p v-if="!listing.total" class="none">{{ picked.length ? "The space that is left is too small for anything we sell. Take something out, or keep your plan." : "This space is smaller than everything we sell. Check the three numbers. One of them may be too small." }}</p>
      <ul class="cards">
        <li v-for="c in listing.cards" :key="c.item">
          <ProductCard :card="c" />
          <button v-if="c.category !== 'rugs'" type="button" class="btn line slim" :disabled="turned(c)" :aria-label="`${turned(c) ? 'Fits if you turn it' : 'Place it here'}: ${c.name}`" @click="put(c)">{{ turned(c) ? "Fits if you turn it" : "Place it here" }}</button>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.try { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: var(--t-3) !important; max-width: none !important; }
.plan { background: var(--rod-5); }
.plan .wrap { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; padding-block: 0.875rem; }
.plan ul { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.plan li { display: flex; align-items: center; gap: 0.5rem; padding-left: 0.75rem; background: #fff; border-radius: var(--r); border-bottom: 4px solid var(--rod); font-size: var(--t-2); font-weight: 650; }
.plan li a { text-decoration: none; }
.plan li a:hover { text-decoration: underline; }
.plan li button { display: grid; place-items: center; width: 2.25rem; height: 2.25rem; }
.rest { margin-right: auto; }
.head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.5rem 2rem; margin-top: 2.5rem; }
.kinds { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1rem; }
.kinds button { min-height: var(--tap); padding: 0.25rem 0.75rem; border-radius: var(--r); box-shadow: inset 0 0 0 2px var(--line-2); font-size: var(--t-2); font-weight: 650; }
.kinds button:hover { box-shadow: inset 0 0 0 2px var(--ink); }
.kinds span { color: var(--soft); font-weight: 500; }
.kinds [aria-pressed="true"] { background: var(--ink); color: #fff; box-shadow: none; }
.kinds [aria-pressed="true"] span { color: inherit; }
.none { margin-top: 1rem; max-width: 38rem; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(15rem, 44%), 1fr)); gap: 2.25rem 1.25rem; margin-top: 1.5rem; }
.cards li { display: grid; grid-template-rows: 1fr auto; gap: 0.75rem; justify-items: start; }
.cards li > :first-child { width: 100%; }
@media (max-width: 40rem) { .cards { gap: 1.75rem 0.75rem; } }
</style>
