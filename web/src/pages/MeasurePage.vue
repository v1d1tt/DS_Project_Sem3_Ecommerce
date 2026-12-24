<script setup lang="ts">
// The idea of the store on one page: three measures, one scale, ten colours.
import Stage from "../product/Stage.vue";
import TextPage from "../parts/TextPage.vue";
import type { MeasurePage } from "../router";
import { lineup, sizeCounts, store } from "../shop/catalogue";
import { classText, length, plural } from "../shop/format";
import { usePage } from "../shop/page";

const page = usePage<MeasurePage>();
const first = page.value.detail.colours[0]!;
const size = page.value.detail.size;
/** The drawing is a little wider than 2 m, so that the last class runs out of it. */
const WIDE = 2200;
const classes = store.sizeClasses.map((c) => ({ id: c.id, part: ((c.mm ?? WIDE) / WIDE) * 100, count: sizeCounts[c.id - 1]!, sample: lineup.find((l) => l.rod === c.id) }));
</script>

<template>
  <TextPage :rod="5" title="How we measure" line="Three measures, one scale, ten colours.">
    <section class="prose">
      <h2>A colour is a length</h2>
      <p>Every length in the store has a rod, and the colour of the rod tells you how long it is. Red is always {{ classText(2) }}. Orange is always {{ classText(10).toLowerCase() }}. The number stands next to the colour, so you never have to know the colours or to see them.</p>
      <ol class="classes full">
        <li v-for="c in classes" :key="c.id" :class="`rod-${c.id}`">
          <RouterLink :to="`/search?size=${c.id}`">
            <span class="name num">{{ classText(c.id) }}</span>
            <svg width="100%" height="30" aria-hidden="true"><rect :width="`${c.part}%`" height="30" rx="2" /></svg>
            <span class="count"><span class="num">{{ plural(c.count, "product") }}</span><span v-if="c.sample" class="soft">like {{ c.sample.name }}</span></span>
          </RouterLink>
        </li>
      </ol>
    </section>

    <section class="three">
      <div class="prose">
        <h2>Three measures</h2>
        <p>Width goes from left to right when the front looks at you. Depth goes from the front to the back. Height goes from the floor to the highest point.</p>
        <p>The {{ page.card.name }} is {{ length(size.w) }} wide, {{ length(size.d) }} deep and {{ length(size.h) }} high.</p>
        <p>The rods in a photo stand only along the sides that the photo shows at their true length. When a photo looks at a thing from the corner, the page gives you a scale bar instead, and all three measures are in the text.</p>
      </div>
      <Stage :class="`rod-${page.card.size_class}`" class="stage" :photo="first.photos[0]!" :size="size" :sides="first.sides" :alt="page.card.name" />
    </section>

    <section class="prose">
      <h2>One scale</h2>
      <p>When two things are in one picture, they are at one scale. That is true for the shelf on the home page, for the drawings at the top of each list, for your cart and for the comparison. In a list, press To scale to see all products that way.</p>
      <p>Some products can also show at their real size on your screen. A screen does not know how large it is, so you hold a bank card against it once.</p>
    </section>

    <section class="prose">
      <h2>Where the numbers come from</h2>
      <p>Most measures come with the photos, from an open data set. We checked them against the photos and corrected the ones that could not be true. Some small things, most of the jewellery for example, had no measures. For these we estimated the size from the photo and from things of the same kind.</p>
    </section>
  </TextPage>
</template>

<style scoped>
.classes { margin-top: 1rem; }
.classes a { display: grid; grid-template-columns: 8rem minmax(0, 1fr) 16rem; align-items: center; gap: 1.25rem; padding: 0.3125rem 0; text-decoration: none; }
.classes rect { fill: var(--rod); transition: height var(--quick); }
.rod-1 rect { stroke: var(--deep); }
.name { font-weight: 750; }
.classes a:hover .name { text-decoration: underline; }
.count { display: grid; font-size: var(--t-2); line-height: 1.35; font-weight: 650; }
.count .soft { font-weight: 400; }
.three { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 2rem clamp(2rem, 5vw, 5rem); align-items: center; }
.stage { min-width: 0; }
@media (max-width: 52rem) {
  .three { grid-template-columns: minmax(0, 1fr); }
  .classes a { grid-template-columns: minmax(0, 1fr) auto; gap: 0.125rem 1rem; padding: 0.5rem 0; }
  .classes svg { grid-column: 1 / -1; grid-row: 2; }
  .count { text-align: right; }
  .count .soft { display: none; }
}
</style>
