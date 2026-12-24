<script setup lang="ts">
// The idea of the store on one page: three measures, one scale, ten colours.
import Stage from "../product/Stage.vue";
import TextPage from "../parts/TextPage.vue";
import type { MeasurePage } from "../router";
import { department, lineup, sizeCounts, store } from "../shop/catalogue";
import { classText, length, plural } from "../shop/format";
import { usePage } from "../shop/page";

const page = usePage<MeasurePage>();
const first = page.value.detail.colours[0]!;
const size = page.value.detail.size;
const sofa = department("furniture")!.sign;
/** The drawing is a little wider than 2 m, so that the last class runs out of it. */
const WIDE = 2200;
const classes = store.sizeClasses.map((c) => ({ id: c.id, part: ((c.mm ?? WIDE) / WIDE) * 100, count: sizeCounts[c.id - 1]!, sample: lineup.find((l) => l.rod === c.id) }));
</script>

<template>
  <TextPage title="How we measure" line="Three measurements, one scale, ten colours.">
    <section class="prose">
      <h2>Each colour is a length</h2>
      <p>Every product has a coloured rod. The colour tells you how long its longest side is. Red is always {{ classText(2) }}. Orange is always {{ classText(10).toLowerCase() }}. The number is always next to the colour, so you never have to learn the colours, or see them.</p>
      <p>Each department takes the colour of one of its products. Furniture is orange because the {{ sofa.name }} is {{ length(sofa.side) }} long.</p>
      <ol class="classes full wide">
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
        <h2>Three measurements</h2>
        <p>Width runs from left to right when the front faces you. Depth runs from front to back. Height runs from the floor to the highest point.</p>
        <p>The {{ page.card.name }} is {{ length(size.w) }} wide, {{ length(size.d) }} deep and {{ length(size.h) }} high.</p>
        <p>A photo has rods only along the sides that it shows at their true length. If a photo is taken from a corner, you get a scale bar instead, and all three measurements are in the text.</p>
      </div>
      <Stage :class="`rod-${page.card.size_class}`" class="stage" :photo="first.photos[0]!" :size="size" :sides="first.sides" :alt="page.card.name" />
    </section>

    <section class="prose">
      <h2>One scale</h2>
      <p>When two products share a picture, they are at the same scale. That goes for the line-up on the home page, the drawings at the top of each list, your cart and the comparison. In any list, press To scale to see every product that way.</p>
      <p>Small products can also show at real size on your screen. A screen doesn't know how large it is, so you hold a bank card against it once.</p>
    </section>

    <section class="prose">
      <h2>Where the numbers come from</h2>
      <p>Most measurements come with the photos, from an open data set. We checked them against the photos and corrected the ones that could not be right. Some small items, such as most of the jewellery, had none. We estimated those from the photo and from similar items.</p>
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
