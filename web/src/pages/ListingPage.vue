<script setup lang="ts">
// Every list of products: departments, categories, search, deals and new products. The address holds
// the whole state, so Back takes one filter away and a link shows the same list to someone else.
import { computed, nextTick, ref, toRaw, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Filters from "../list/Filters.vue";
import ListHead from "../list/ListHead.vue";
import NoMatch from "../list/NoMatch.vue";
import ScaleView from "../list/ScaleView.vue";
import { chipsOf, cut, type Edit } from "../list/chips";
import Icon from "../parts/Icon.vue";
import ProductCard from "../parts/ProductCard.vue";
import type { Query, Sort } from "../engine/types";
import type { ListingPage } from "../router";
import { plural } from "../shop/format";
import { usePage } from "../shop/page";
import { listView } from "../shop/prefs";
import { noFilters, SORTS, writeQuery } from "../shop/query";

const page = usePage<ListingPage>();
const route = useRoute();
const router = useRouter();
const name = String(route.name);

/** What the page itself sets. The shopper cannot take it away here, so it is no filter. */
const fixed = new Set<string>([...(page.value.place.department ? ["category"] : []), ...(name === "deals" ? ["sale"] : []), ...(name === "new" ? ["is_new"] : [])]);
const chips = computed(() => chipsOf(page.value.query, page.value.listing, fixed));
/** What the address says, or else what the shopper chose last. */
const scaled = computed(() => route.query.view === "scale" || (!route.query.view && listView.value === "scale"));
const usual: Sort = name === "new" ? "newest" : "best";
/** With no words to match, the best match is what sells most. */
const sorts = computed(() => SORTS.filter((s) => s.id !== (page.value.query.text ? "" : "popular")).map((s) => (s.id === "best" && !page.value.query.text ? { ...s, name: "Most popular" } : s)));

function address(edit: Edit) {
  const q = structuredClone(toRaw(page.value.query));
  q.page = 1;
  edit(q);
  const query = writeQuery(q, page.value.place);
  if (name === "deals") delete query.sale;
  if (name === "new") delete query.new;
  if (q.sort === usual) delete query.sort;
  else if (q.sort === "best") query.sort = "popular";
  if (scaled.value) query.view = "scale";
  return { path: route.path, query };
}
const top = ref<HTMLElement>();
/** Back to the first product when the shopper changed the list from further down. */
async function showTop() {
  await nextTick();
  if ((top.value?.getBoundingClientRect().top ?? 0) < 0) top.value!.scrollIntoView({ block: "start" });
}
async function change(edit: Edit) {
  await router.push(address(edit));
  await showTop();
}
/** The same search with one limit less. When the page itself sets that limit, the shopper goes to a wider page. */
function widen(q: Query) {
  const { department, category } = page.value.place;
  const view = scaled.value ? { view: "scale" } : {};
  if ((department && !q.department) || (name === "deals" && !q.filters.sale) || (name === "new" && !q.filters.is_new)) return router.push({ path: "/search", query: { ...writeQuery(q), ...view } });
  if (category && !q.filters.category.length) return router.push({ path: `/d/${department}`, query: { ...writeQuery(q, { department }), ...view } });
  return change((now) => Object.assign(now, q));
}
const clear = () => change((q) => { q.filters = { ...noFilters(), category: page.value.place.category ? q.filters.category : [] }; for (const r of page.value.listing.readings) q.text = cut(q.text, r.phrase); });
const view = (scale: boolean) => { listView.value = scale ? "scale" : "photos"; const to = address(() => undefined); if (page.value.query.page > 1) to.query.page = page.value.query.page; if (scale) to.query.view = "scale"; else delete to.query.view; void router.replace(to); };
const pageLink = (n: number) => address((q) => { q.page = n; });

// The filters are one part: a column on wide screens, a sheet on small ones.
const sheet = ref<HTMLDialogElement>();
const openSheet = () => sheet.value!.showModal();
watch(() => route.path, () => sheet.value?.close());
</script>

<template>
  <div class="list">
    <ListHead :page="page" :name="name" />

    <div class="wrap body" data-asks>
      <aside class="side" aria-label="Filters"><Filters :query="page.query" :facets="page.listing.facets" :readings="page.listing.readings" :fixed="fixed" @edit="change" /></aside>

      <section ref="top" class="main" aria-label="Products">
        <div class="bar">
          <p class="total" aria-live="polite"><strong class="num">{{ plural(page.listing.total, "product") }}</strong></p>
          <button type="button" class="btn line slim filter" @click="openSheet"><Icon name="filter" :size="20" />Filter<span v-if="chips.length" class="num">({{ chips.length }})</span></button>
          <div class="views" role="group" aria-label="View">
            <button type="button" :aria-pressed="!scaled" @click="view(false)">Photos</button>
            <button type="button" :aria-pressed="scaled" @click="view(true)"><Icon name="ruler" :size="20" />To scale</button>
          </div>
          <label class="sort"><span>Sort by</span>
            <select class="input" :value="page.query.sort === 'popular' && !page.query.text ? 'best' : page.query.sort" @change="(e) => change((q) => { q.sort = (e.target as HTMLSelectElement).value as Sort; })">
              <option v-for="s in sorts" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select>
          </label>
        </div>

        <p v-if="page.listing.corrected.length" class="note">We read <s v-for="c in page.listing.corrected" :key="c.from">{{ c.from }}</s> as <strong>{{ page.listing.corrected.map((c) => c.to).join(" ") }}</strong>.</p>
        <p v-if="page.listing.partial" class="note">Nothing matches all of these words. Here are the closest products.</p>

        <ul v-if="chips.length" class="chips" aria-label="Filters that are on">
          <li v-for="c in chips" :key="c.key"><button type="button" :aria-label="`Remove ${c.text}`" @click="change(c.off)">{{ c.text }}<Icon name="close" :size="14" /></button></li>
          <li><button type="button" class="link" @click="clear">Clear all</button></li>
        </ul>

        <NoMatch v-if="!page.listing.total" :page="page" @widen="widen" />
        <ScaleView v-else-if="scaled" :cards="page.listing.cards" />
        <TransitionGroup v-else tag="ul" name="grid" class="grid">
          <li v-for="(c, i) in page.listing.cards" :key="c.item"><ProductCard :card="c" :eager="i < 4" :level="2" sizes="(max-width: 40rem) 46vw, (max-width: 64rem) 30vw, 19rem" /></li>
        </TransitionGroup>

        <nav v-if="page.listing.pages > 1" class="pages" aria-label="Pages">
          <RouterLink v-if="page.listing.page > 1" :to="pageLink(page.listing.page - 1)" rel="prev" @click="showTop"><Icon name="left" :size="18" />Previous</RouterLink>
          <RouterLink v-for="n in page.listing.pages" :key="n" :to="pageLink(n)" class="num" :aria-label="`Page ${n}`" :aria-current="n === page.listing.page ? 'page' : undefined" @click="showTop">{{ n }}</RouterLink>
          <RouterLink v-if="page.listing.page < page.listing.pages" :to="pageLink(page.listing.page + 1)" rel="next" @click="showTop">Next<Icon name="right" :size="18" /></RouterLink>
        </nav>
      </section>
    </div>

    <dialog ref="sheet" class="sheet" aria-label="Filters" @click.self="sheet!.close()">
      <div class="inside">
        <div class="top"><h2>Filters</h2><button type="button" class="close" aria-label="Close filters" @click="sheet!.close()"><Icon name="close" /></button></div>
        <div class="scroll"><Filters :query="page.query" :facets="page.listing.facets" :readings="page.listing.readings" :fixed="fixed" @edit="change" /></div>
        <div class="foot"><button type="button" class="btn line" :disabled="!chips.length" @click="clear">Clear all</button><button type="button" class="btn" @click="sheet!.close()">{{ page.listing.total ? `Show ${plural(page.listing.total, "product")}` : "No products" }}</button></div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.body { display: grid; grid-template-columns: 17rem minmax(0, 1fr); gap: 0 2.75rem; margin-top: 1.75rem; }
.side { position: sticky; top: 0; align-self: start; max-height: calc(100dvh - var(--foot, 0rem)); scroll-padding-block: 1rem; overflow-y: auto; scrollbar-width: thin; overscroll-behavior: contain; padding: 0.25rem 0.75rem 2rem 4px; margin-left: -4px; }
.main { min-width: 0; scroll-margin-top: 0.75rem; }
.bar { display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem 1.25rem; min-height: 3rem; margin-bottom: 1rem; }
.total { margin-right: auto; font-size: var(--t-4); }
.filter { display: none; }
.views { display: inline-flex; border: 2px solid var(--ink); border-radius: var(--r); }
.views button { display: inline-flex; align-items: center; gap: 0.5rem; min-height: var(--tap); padding: 0 0.875rem; font-weight: 650; }
.views button:hover { background: var(--ground-2); }
.views [aria-pressed="true"] { background: var(--ink); color: #fff; }
.sort { display: inline-flex; align-items: center; gap: 0.625rem; font-weight: 650; }
.sort .input { width: auto; min-height: 2.75rem; padding-block: 0.25rem; font-weight: 400; }
.note { margin-bottom: 0.75rem; }
.note s { margin-right: 0.25rem; color: var(--soft); }
.chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 1.25rem; }
.chips button:not(.link) { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.25rem; padding: 0 0.625rem 0 0.75rem; background: var(--ink); color: #fff; font-weight: 650; font-size: var(--t-2); border-radius: var(--r); }
.chips button:not(.link):hover { background: var(--ink-2); }
.chips .link { min-height: 2.25rem; padding: 0 0.5rem; }
.grid { position: relative; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(46%, 13.75rem), 1fr)); gap: 2.25rem 1.25rem; }
.grid > li { min-width: 0; }
.grid-move { transition: transform var(--move) var(--out); }
.grid-leave-active { display: none; }
.pages { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.5rem; margin-top: 3rem; }
.pages a { display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem; min-width: 2.75rem; min-height: 2.75rem; padding: 0 0.75rem; font-weight: 650; text-decoration: none; border: 2px solid transparent; border-radius: var(--r); }
.pages a:hover { border-color: var(--ink); }
.pages [aria-current] { background: var(--ink); color: #fff; }

.sheet { width: min(26rem, 100vw); max-width: none; height: 100dvh; max-height: none; margin: 0 0 0 auto; padding: 0; border: 0; background: #fff; color: inherit; }
.sheet::backdrop { background: rgb(29 26 34 / 0.45); }
.sheet[open] { animation: come var(--move) var(--out); }
@keyframes come { from { transform: translateX(100%); } }
.inside { display: grid; grid-template-rows: auto 1fr auto; height: 100%; }
.top { display: flex; align-items: center; justify-content: space-between; padding: 0.625rem 0.625rem 0.625rem 1.25rem; border-bottom: 1px solid var(--line); }
.top h2 { font-size: var(--t-5); }
.close { width: 2.75rem; height: 2.75rem; display: grid; place-items: center; }
.scroll { overflow-y: auto; padding: 1rem 1.25rem; overscroll-behavior: contain; }
.foot { display: grid; grid-template-columns: auto 1fr; gap: 0.75rem; padding: 0.875rem 1.25rem max(0.875rem, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }

@media (max-width: 64rem) {
  .body { grid-template-columns: minmax(0, 1fr); margin-top: 1.25rem; }
  .side { display: none; }
  .filter { display: inline-flex; min-height: 2.75rem; font-size: var(--t-3); }
}
@media (max-width: 48rem) {
  .bar { display: grid; grid-template-columns: 1fr 1fr; gap: 0.625rem; }
  .total { order: -2; }
  .sort { order: -1; }
  .views button { flex: 1; justify-content: center; padding: 0 0.375rem; }
  .views .icon { display: none; }
  .sort span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .sort .input { width: 100%; min-width: 0; padding-right: 1.75rem; background-position: right 0.5rem center; }
  .grid { gap: 1.75rem 0.875rem; }
}
</style>
