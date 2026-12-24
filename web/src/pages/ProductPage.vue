<script setup lang="ts">
// One product. The address holds the chosen colour and size, so a link shows the same thing.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch, type Component } from "vue";
import { useRoute, useRouter } from "vue-router";
import CardRow from "../parts/CardRow.vue";
import Crumbs from "../parts/Crumbs.vue";
import Icon from "../parts/Icon.vue";
import Photo from "../parts/Photo.vue";
import Price from "../parts/Price.vue";
import type { Choice } from "../engine/types";
import BuyBox from "../product/BuyBox.vue";
import Details from "../product/Details.vue";
import LifeSize from "../product/LifeSize.vue";
import NextTo from "../product/NextTo.vue";
import Rod from "../product/Rod.vue";
import Reviews from "../product/Reviews.vue";
import Stage from "../product/Stage.vue";
import { useBox } from "../product/useBox";
import { around, swipe } from "../product/photos";
import type { ProductPage } from "../router";
import { photoFor } from "../product/facts";
import { category, classOf, department } from "../shop/catalogue";
import { longest } from "../shop/format";
import { usePage } from "../shop/page";
import { say } from "../shop/say";
import { apply, engine, shop } from "../shop/store";

const page = usePage<ProductPage>();
const route = useRoute();
const router = useRouter();
const card = computed(() => page.value.card);
const detail = computed(() => page.value.detail);
const d = computed(() => department(card.value.department)!);
const c = computed(() => category(card.value.category)!.category);

// The ready-made page shows the first choice. The address counts as soon as the page is live.
const live = ref(false);
const colour = computed(() => {
  const asked = live.value ? card.value.colours.findIndex((x) => x.id === route.query.colour) : -1;
  return asked >= 0 ? asked : card.value.colour;
});
const choices = shallowRef<Choice[] | null>(null);
const size = computed(() => {
  const asked = live.value ? detail.value.sizes.find((s) => s.id === route.query.size) : undefined;
  return asked?.id ?? (detail.value.scale ? null : firstSize(card.value.colours[colour.value]!.id));
});
/** The first size in stock. Until the stock of today is here, the stock from the time when the page was made. */
function firstSize(colour: string) {
  const there = choices.value ? choices.value.find((c) => c.colour === colour && c.left > 0)?.size : detail.value.colours.find((c) => c.id === colour)!.first_size;
  return there ?? detail.value.sizes[0]?.id ?? null;
}
const own = computed(() => detail.value.sizes.find((s) => s.id === size.value) ?? null);
const real = computed(() => own.value ?? detail.value.size);
const pick = (change: { colour?: string; size?: string }) => { at.value = 0; void router.replace({ query: { ...route.query, ...change } }); };

const load = async () => { choices.value = await (await engine()).choices(detail.value.item); };

const view = ref<"photo" | "next" | "3d" | "life">("photo");
const at = ref(0);
const shown = computed(() => detail.value.colours[colour.value]!);
/** Which photo the stage shows. Another colour can have less photos. */
const nth = computed(() => (shown.value.photos[at.value] ? at.value : 0));
const photo = computed(() => shown.value.photos[nth.value]!);
const main = computed(() => photoFor(shown.value.photos[0]!, shown.value.sides, detail.value.size, real.value));
const altOf = (i: number) => { const p = shown.value.photos[i]!; return `${card.value.name} in ${card.value.colours[colour.value]!.name.toLowerCase()}${p.note ? `, ${p.note}` : ""}`; };
/** Real size on a screen makes sense for things that fit on a desk. */
const VIEWS = computed(() => {
  const all: { id: typeof view.value; name: string }[] = [{ id: "photo", name: "Photo" }, { id: "next", name: "Next to…" }];
  if (shown.value.model) all.push({ id: "3d", name: "3D" });
  if (longest(real.value) <= 450 && main.value.mm! <= 450) all.push({ id: "life", name: "Real size" });
  return all;
});
const show = (i: number) => { view.value = "photo"; at.value = i; };
// The 3D view and its library load only when a visitor opens it. defineAsyncComponent would add bytes to every page.
const ModelView = shallowRef<Component>();
watch(view, async (v) => {
  if (v !== "3d") return;
  try {
    ModelView.value ??= (await import("../product/ModelView.vue")).default;
  } catch {
    view.value = "photo";
    say("The 3D view did not load. Check your connection and try again.", undefined, "bad");
  }
});
// The close-up loads only when a visitor opens it, like the 3D view.
const CloseUp = shallowRef<Component>();
const closeUp = useTemplateRef<{ open: () => void }>("closeUp");
async function enlarge(e: MouseEvent) {
  // The close-up gives the focus back to what had it. Safari gives a button no focus on a click.
  (e.currentTarget as HTMLElement).focus();
  try {
    CloseUp.value ??= (await import("../product/CloseUp.vue")).default;
  } catch {
    say("The large photo did not load. Check your connection and try again.", undefined, "bad");
    return;
  }
  await nextTick();
  closeUp.value?.open();
}
const swiping = swipe((by) => { at.value = around(nth.value, by, shown.value.photos.length); });
// A colour or a size without this view goes back to the photo.
watch(VIEWS, (all) => { if (!all.some((v) => v.id === view.value)) view.value = "photo"; });

const box = useTemplateRef<InstanceType<typeof BuyBox>>("box");
/** The height of the right column. One that is higher than the window must scroll, or its lower end is out of reach. */
const side = ref<HTMLElement>();
const column = useBox(side);
// Not in the template: the finished page would get a style attribute.
watch(() => column.h, (h) => side.value?.style.setProperty("--high", `${h}px`));
const buying = ref(true);
let watcher: IntersectionObserver | undefined;
onMounted(() => {
  live.value = true;
  void load();
  void apply({ type: "view", item: detail.value.item }).catch(() => undefined);
  watcher = new IntersectionObserver(([e]) => { buying.value = e!.isIntersecting || e!.boundingClientRect.top > 0; });
  watcher.observe(document.getElementById("add")!);
});
onBeforeUnmount(() => watcher?.disconnect());
watch(shop, (next, old) => { if (old && next) void load(); });
const recent = computed(() => (live.value ? (shop.value?.recent.filter((r) => r.item !== card.value.item) ?? []) : []));
</script>

<template>
  <div class="product" :class="`rod-${classOf(longest(real))}`">
    <div class="wrap">
      <Crumbs class="crumbs" :trail="[{ name: d.name, to: `/d/${d.id}` }, { name: c.name, to: `/d/${d.id}/${c.id}` }]" :here="card.name" />
      <div class="split">
        <section class="look" aria-label="Photos">
          <div class="easel" :class="{ tall: view !== 'photo' }">
            <Stage v-if="view === 'photo' || (view === '3d' && !ModelView)" :photo="photo" :size="real" :sides="shown.sides" :alt="altOf(nth)" />
            <NextTo v-else-if="view === 'next'" :photo="main" :size="real" :name="card.name" :category="card.category" />
            <component :is="ModelView" v-else-if="view === '3d' && shown.model" :key="shown.model" :src="shown.model" :name="card.name" :size="real" :photo="main" :rod="Rod" />
            <LifeSize v-else :photo="main" :name="card.name" />
            <button v-if="view === 'photo'" type="button" class="enlarge no-print" :aria-label="`Enlarge photo ${nth + 1} of ${shown.photos.length}`" v-on="swiping" @click="enlarge"><span><Icon name="expand" /></span></button>
            <div class="views" role="group" aria-label="View">
              <button v-for="v in VIEWS" :key="v.id" type="button" :aria-pressed="view === v.id" @click="view = v.id">{{ v.name }}</button>
            </div>
          </div>
          <ul v-if="shown.photos.length > 1" class="thumbs">
            <li v-for="(p, i) in shown.photos" :key="p.src">
              <button type="button" :aria-label="altOf(i)" :aria-current="view === 'photo' && i === nth" :class="p.kind" @click="show(i)"><Photo :photo="p" alt="" sizes="88px" /></button>
            </li>
          </ul>
        </section>
        <div ref="side" class="right"><BuyBox ref="box" :card="card" :detail="detail" :colour="colour" :size="size" :choices="choices" @colour="(id) => pick({ colour: id, ...(size && { size }) })" @size="(id) => pick({ size: id })" /></div>
        <Details class="text" :card="card" :detail="detail" :size="own" />
      </div>
      <Reviews class="part" :card="card" :detail="detail" />
      <CardRow v-if="page.related.together.length" class="part" title="Often bought with it" :cards="page.related.together" />
      <CardRow v-if="page.related.similar.length" class="part" title="Similar things" :cards="page.related.similar" :to="`/d/${d.id}/${c.id}`" :more="`All ${c.name.toLowerCase()}`" />
      <CardRow v-if="recent.length" class="part" title="You looked at" :cards="recent" />
    </div>
    <component :is="CloseUp" v-if="CloseUp" ref="closeUp" :at="nth" :photos="shown.photos" :alts="shown.photos.map((_, i) => altOf(i))" @update:at="(i: number) => (at = i)" />
    <Transition name="up">
      <div v-if="!buying" class="bar no-print" data-foot>
        <div class="wrap"><Photo :photo="main" alt="" sizes="48px" /><p><strong>{{ card.name }}</strong><Price :price="box?.price ?? card.price" :was="box?.was ?? null" /></p><button type="button" class="btn" :disabled="box?.out" @click="box?.add()">{{ box?.out ? "Sold out" : "Add to cart" }}</button></div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.crumbs { padding-block: 1rem; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(20rem, 27rem); grid-template-rows: auto 1fr; gap: 0 clamp(2rem, 4.5vw, 4.5rem); align-items: start; }
.easel { position: relative; height: clamp(24rem, 46vw, 41rem); background: var(--wash); border-radius: var(--r); overflow: hidden; }
/* The whole photo is one button. The mark in the corner says so; the view buttons lie above it. */
.enlarge { position: absolute; inset: 0; cursor: zoom-in; touch-action: pan-y pinch-zoom; -webkit-tap-highlight-color: transparent; }
.enlarge span { position: absolute; right: 0.5rem; bottom: 0.5rem; display: grid; place-items: center; width: 2.75rem; height: 2.75rem; background: #fff; border: 2px solid var(--ink); border-radius: var(--r); }
.enlarge:hover span { background: var(--ink); color: #fff; }
.enlarge:focus-visible { outline-offset: -3px; box-shadow: inset 0 0 0 6px #fff; }
.views { position: absolute; left: 1rem; top: 1rem; display: inline-flex; background: #fff; border: 2px solid var(--ink); border-radius: var(--r); }
.views button { min-height: var(--tap); padding: 0 0.875rem; font-weight: 650; }
.views button:hover { background: var(--ground-2); }
.views button[aria-pressed="true"] { background: var(--ink); color: #fff; }
.thumbs { display: flex; gap: 0.625rem; margin-top: 0.625rem; overflow-x: auto; scrollbar-width: none; padding: 3px; margin-inline: -3px; }
.thumbs button { display: block; width: 5.5rem; height: 5.5rem; padding: 0.5rem; background: #fff; border-radius: var(--r); box-shadow: inset 0 0 0 1px var(--line); }
.thumbs .main { background: var(--wash); box-shadow: none; }
.thumbs .scene { padding: 0; }
.thumbs img { width: 100%; height: 100%; object-fit: contain; border-radius: var(--r); }
.thumbs .scene img { object-fit: cover; }
.thumbs button:hover { box-shadow: 0 0 0 2px var(--line-2); }
.thumbs [aria-current="true"] { box-shadow: 0 0 0 3px var(--ink) !important; }
.right { grid-area: 1 / 2 / span 2; position: sticky; top: min(1.25rem, calc(100dvh - var(--high, 0px) - 6rem)); padding-bottom: 1rem; }
.text { margin-top: 3rem; }
.part { margin-top: clamp(3rem, 6vw, 5rem); }
.bar { position: sticky; bottom: 0; z-index: 25; background: #fff; border-top: 2px solid var(--ink); margin-top: 2rem; }
.bar .wrap { display: flex; align-items: center; gap: 1rem; min-height: 4.5rem; padding-block: 0.5rem; }
.bar img { width: 3.25rem; height: 3.25rem; object-fit: contain; background: var(--wash); padding: 0.25rem; border-radius: var(--r); }
.bar p { display: grid; min-width: 0; margin-right: auto; }
.bar .btn { white-space: nowrap; padding-inline: 1rem; }
.bar strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.up-enter-active, .up-leave-active { transition: transform var(--move) var(--out); }
.up-enter-from, .up-leave-to { transform: translateY(100%); }
@media (max-width: 64rem) {
  .split { grid-template: none / minmax(0, 1fr); }
  .right { grid-area: auto; position: static; margin-top: 1.5rem; }
  .text { margin-top: 2.5rem; }
  .easel { height: clamp(23rem, 100vw, 38rem); margin-inline: calc(var(--side) * -1); border-radius: 0; }
}
/* On a phone the name and the price are on the first screen. */
@media (max-width: 40rem) {
  .crumbs { padding-block: 0.25rem; }
  .crumbs :deep(li) { min-height: 2.25rem; }
  .crumbs :deep(li:not(:nth-last-child(2))) { display: none; }
  .crumbs :deep(li::before) { margin-left: 0.125rem; transform: rotate(-135deg); }
  .easel { height: clamp(19rem, 41svh, 26rem); }
  .easel.tall { height: 27rem; }
  .views { left: 0.5rem; top: 0.5rem; }
  .views button { padding-inline: 0.75rem; }
  .enlarge span { top: 0.5rem; bottom: auto; }
  .thumbs { gap: 0.5rem; margin-top: 0.5rem; }
  .thumbs button { width: 3.75rem; height: 3.75rem; padding: 0.25rem; }
  .right { margin-top: 1rem; }
}
@media (max-width: 23rem) { .views button { padding-inline: 0.375rem; } }
</style>
