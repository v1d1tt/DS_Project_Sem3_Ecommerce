<script setup lang="ts">
// All departments as rods. A department has the size of the product that stands for it,
// which it names, and every row adds up to ten.
import { ref } from "vue";
import Photo from "../parts/Photo.vue";
import { departments } from "../shop/catalogue";
import { length } from "../shop/format";
import { useNear } from "../shop/near";
import { rowsOf, second } from "./wall";

const wall = ref<HTMLElement>();
const near = useNear(wall, "(min-width: 52.01rem)");

const rows = rowsOf(departments).map((row, i) => (i % 2 ? row : row.reverse()));
</script>

<template>
  <section ref="wall" class="wall" aria-labelledby="departments">
    <div class="wrap"><h2 id="departments">Twelve departments, from sofas to rings</h2></div>
    <div v-for="(row, i) in rows" :key="i" class="row">
      <div v-for="d in row" :key="d.id" class="block" :class="[`rod-${d.rod}`, `len-${d.rod}`, { short: d.rod < 4, second: second(departments, d) }]">
        <div class="text">
          <h3><RouterLink :to="`/d/${d.id}`">{{ d.rod < 4 ? d.short : d.name }}</RouterLink></h3>
          <p class="size"><span class="thing">{{ d.sign.name }}, </span><span class="num">{{ length(d.sign.side) }}</span></p>
          <ul v-if="d.rod > 5">
            <li v-for="c in d.categories.slice(0, d.rod > 8 ? 8 : 6)" :key="c.id"><RouterLink :to="`/d/${d.id}/${c.id}`">{{ c.name }}</RouterLink></li>
          </ul>
        </div>
        <!-- The products of a department stand on one floor, at one scale. A small screen shows one of them. -->
        <svg v-if="near" class="goods" :viewBox="`0 ${-d.row.h} ${d.row.w} ${d.row.h}`" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
          <image v-for="g in d.row.items" :key="g.src" :href="`${g.src}-s.avif`" :x="g.x" :y="g.y" :width="g.w" :height="g.h" />
        </svg>
        <Photo class="sign" :photo="d.sign.photo" alt="" sizes="6rem" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.wall { margin-top: clamp(3rem, 6vw, 5rem); }
.wall .wrap { margin-bottom: 1.5rem; }
.row { display: flex; gap: 3px; }
.row + .row { margin-top: 3px; }
.block { position: relative; flex: var(--len) 1 0; min-width: 0; height: clamp(13rem, 16vw, 15.5rem); display: flex; gap: 1.5rem; background: var(--rod); color: var(--on); overflow: hidden; }
/* One mark for each unit of the rod, on the edge where the products stand. */
.block::before { content: ""; position: absolute; inset: auto 0 0; height: 0.5rem; background: linear-gradient(90deg, var(--deep) 2px, transparent 0) 0 0 / calc(100% / var(--len)) 100%; }
.text { flex: none; position: relative; z-index: 1; padding: 1.25rem 0 1.25rem 1.25rem; }
.block:first-child .text { padding-left: var(--side); }
h3 { font-size: clamp(1.25rem, 0.9rem + 1.3vw, 2.125rem); font-weight: 800; letter-spacing: -0.02em; line-height: 1; }
h3 a { text-decoration: none; }
h3 a::after { content: ""; position: absolute; inset: 0 -100vw 0 0; }
.size { position: relative; margin-top: 0.375rem; font-size: 0.9375rem; font-weight: 550; line-height: 1.25; }
.num { white-space: nowrap; font-weight: 750; }
.block:hover h3 a { text-decoration: underline; text-decoration-thickness: 3px; }
ul { position: relative; display: grid; grid-auto-flow: column; grid-template-rows: repeat(4, auto); gap: 0 1.75rem; margin-top: 0.875rem; width: fit-content; font-size: 0.9375rem; }
li a { display: inline-flex; min-height: 1.625rem; align-items: center; text-decoration: none; font-weight: 550; }
li a:hover { text-decoration: underline; }
.goods { position: relative; flex: 1 1 0; min-width: 0; height: 100%; margin-right: 1.25rem; overflow: visible; }
.block:last-child .goods { margin-right: var(--side); }
.goods image { transition: transform var(--move) var(--out); }
.block:hover image { transform: translateY(-3%); }
.goods image:nth-child(2) { transition-delay: 30ms; } .goods image:nth-child(3) { transition-delay: 60ms; } .goods image:nth-child(4) { transition-delay: 90ms; }
.goods image:nth-child(5) { transition-delay: 120ms; } .goods image:nth-child(6) { transition-delay: 150ms; } .goods image:nth-child(n + 7) { transition-delay: 180ms; }
.sign { display: none; }
.short { flex-direction: column; gap: 0; }
.short .text { padding: 1rem 0 0 1rem; }
.short .goods, .block.short:last-child .goods { height: auto; min-height: 0; width: auto; margin: 0.25rem 1rem 0; }
.len-1 h3, .len-2 h3 { font-size: clamp(0.9375rem, 1.35vw, 1.375rem); }
.short .size { font-size: var(--t-2); }
.len-1 .text { padding-left: 0.75rem; }

/* One department in a row, as stairs from the smallest to the largest. */
@media (max-width: 52rem) {
  .row { display: contents; }
  .wall { display: flex; flex-direction: column; }
  .block { flex: none; order: var(--len); height: 4.75rem; margin-top: 2px; background: linear-gradient(90deg, var(--rod) calc(var(--len) * 10%), var(--wash) 0); align-items: center; }
  .second { order: calc(var(--len) + 10); }
  .block::before, .goods, .thing { display: none; }
  .block .text, .block:first-child .text, .short .text, .len-1 .text { flex-shrink: 1; align-self: stretch; display: grid; align-content: center; padding: 0 0 0 var(--side); }
  .block h3 { font-size: 1.25rem; }
  .block .size { margin-top: 0.125rem; font-size: var(--t-3); }
  .block ul { display: none; }
  .short { flex-direction: row; }
  .block.len-1 .text { padding-left: calc(10% + 0.75rem); } .block.len-2 .text { padding-left: calc(20% + 0.75rem); } .block.len-3 .text { padding-left: calc(30% + 0.75rem); } .block.len-4 .text { padding-left: calc(40% + 0.75rem); }
  :is(.len-1, .len-2, .len-3, .len-4) :is(h3, .size) { color: var(--ink); }
  .sign { flex: none; display: block; align-self: flex-end; width: auto; height: 84%; max-width: 30%; margin: 0 var(--side) 0 auto; object-fit: contain; object-position: 100% 100%; }
}
</style>
