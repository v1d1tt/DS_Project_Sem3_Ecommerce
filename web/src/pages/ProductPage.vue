<script setup lang="ts">
// One product. The address holds the chosen colour and size, so a link shows the same thing.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch, type Component } from "vue";
import { useRoute, useRouter } from "vue-router";
import CardRow from "../parts/CardRow.vue";
import Crumbs from "../parts/Crumbs.vue";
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
import type { ProductPage } from "../router";
import { category, department } from "../shop/catalogue";
import { longest } from "../shop/format";
import { usePage } from "../shop/page";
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
const size = computed(() => {
  const asked = live.value ? detail.value.sizes.find((s) => s.id === route.query.size) : undefined;
  return asked?.id ?? (detail.value.scale ? null : (detail.value.sizes[0]?.id ?? null));
});
const own = computed(() => detail.value.sizes.find((s) => s.id === size.value) ?? null);
const pick = (change: { colour?: string; size?: string }) => { at.value = 0; void router.replace({ query: { ...route.query, ...change } }); };

const choices = shallowRef<Choice[] | null>(null);
const load = async () => { choices.value = await (await engine()).choices(detail.value.item); };

const view = ref<"photo" | "next" | "3d" | "life">("photo");
const at = ref(0);
const shown = computed(() => detail.value.colours[colour.value]!);
const photo = computed(() => shown.value.photos[at.value] ?? shown.value.photos[0]!);
const main = computed(() => shown.value.photos[0]!);
const altOf = (i: number) => { const p = shown.value.photos[i]!; return `${card.value.name} in ${card.value.colours[colour.value]!.name.toLowerCase()}${p.note ? `, ${p.note}` : ""}`; };
/** Real size on a screen makes sense for things that fit on a desk. */
const VIEWS = computed(() => {
  const all: { id: typeof view.value; name: string }[] = [{ id: "photo", name: "Photo" }, { id: "next", name: "Next to…" }];
  if (shown.value.model) all.push({ id: "3d", name: "3D" });
  if (longest(detail.value.size) <= 450 && main.value.mm! <= 450) all.push({ id: "life", name: "Real size" });
  return all;
});
const show = (i: number) => { view.value = "photo"; at.value = i; };
// The 3D view and its library load only when a visitor opens it. defineAsyncComponent would add bytes to every page.
const ModelView = shallowRef<Component>();
watch(view, async (v) => { if (v === "3d") ModelView.value ??= (await import("../product/ModelView.vue")).default; });
// A colour without a model goes back to the photo.
watch(shown, (c) => { if (view.value === "3d" && !c.model) view.value = "photo"; });

const box = useTemplateRef<InstanceType<typeof BuyBox>>("box");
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
  <div class="product" :class="`rod-${card.size_class}`">
    <div class="wrap">
      <Crumbs class="crumbs" :trail="[{ name: d.name, to: `/d/${d.id}` }, { name: c.name, to: `/d/${d.id}/${c.id}` }]" :here="card.name" />
      <div class="split">
        <div class="left">
          <section class="look" aria-label="Photos">
            <div class="stage">
              <Stage v-if="view === 'photo'" :photo="photo" :size="own ?? detail.size" :sides="shown.sides" :alt="altOf(at)" />
              <NextTo v-else-if="view === 'next'" :photo="main" :size="own ?? detail.size" :name="card.name" />
              <component :is="ModelView" v-else-if="view === '3d' && shown.model" :key="shown.model" :src="shown.model" :name="card.name" :size="own ?? detail.size" :photo="main" :rod="Rod" />
              <LifeSize v-else :photo="main" :name="card.name" />
              <div class="views" role="group" aria-label="View">
                <button v-for="v in VIEWS" :key="v.id" type="button" :aria-pressed="view === v.id" @click="view = v.id">{{ v.name }}</button>
              </div>
            </div>
            <ul v-if="shown.photos.length > 1" class="thumbs">
              <li v-for="(p, i) in shown.photos" :key="p.src">
                <button type="button" :aria-label="altOf(i)" :aria-current="view === 'photo' && i === at" :class="p.kind" @click="show(i)"><Photo :photo="p" alt="" sizes="88px" /></button>
              </li>
            </ul>
          </section>
          <Details class="text" :card="card" :detail="detail" :size="own" />
        </div>
        <div class="right"><BuyBox ref="box" :card="card" :detail="detail" :colour="colour" :size="size" :choices="choices" @colour="(id) => pick({ colour: id })" @size="(id) => pick({ size: id })" /></div>
      </div>
      <Reviews class="part" :card="card" :detail="detail" />
      <CardRow v-if="page.related.together.length" class="part" title="Often bought with it" :cards="page.related.together" />
      <CardRow v-if="page.related.similar.length" class="part" title="Similar things" :cards="page.related.similar" :to="`/d/${d.id}/${c.id}`" :more="`All ${c.name.toLowerCase()}`" />
      <CardRow v-if="recent.length" class="part" title="You looked at" :cards="recent" />
    </div>
    <Transition name="up">
      <div v-if="!buying" class="bar no-print" data-foot>
        <div class="wrap"><Photo :photo="main" alt="" sizes="48px" /><p><strong>{{ card.name }}</strong><Price :price="box?.price ?? card.price" :was="box?.was ?? null" /></p><button type="button" class="btn" @click="box?.add()">Add to cart</button></div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.crumbs { padding-block: 1rem; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(20rem, 27rem); gap: 0 clamp(2rem, 4.5vw, 4.5rem); align-items: start; }
.stage { position: relative; height: clamp(24rem, 46vw, 41rem); background: var(--wash); border-radius: var(--r); overflow: hidden; }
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
.right { position: sticky; top: 1.25rem; padding-bottom: 1rem; }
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
  .split { grid-template-columns: minmax(0, 1fr); }
  .left { display: contents; }
  .look { order: 1; }
  .right { order: 2; position: static; margin-top: 1.5rem; }
  .text { order: 3; margin-top: 2.5rem; }
  .stage { height: clamp(23rem, 100vw, 38rem); margin-inline: calc(var(--side) * -1); border-radius: 0; }
}
</style>
