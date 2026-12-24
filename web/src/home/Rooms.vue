<script setup lang="ts">
// Room photos. A photo is some tenths of its row wide; the colour of its label is the size class of the product.
import Photo from "../parts/Photo.vue";
import { productPath, rooms, type Room } from "../shop/catalogue";
import { length, money } from "../shop/format";

const rows: Room[][] = [];
for (const r of rooms) {
  const last = rows[rows.length - 1];
  if (last && last.reduce((n, x) => n + x.wide, r.wide) <= 10) last.push(r);
  else rows.push([r]);
}
</script>

<template>
  <section class="rooms" aria-labelledby="rooms">
    <div class="wrap"><h2 id="rooms">Shop the room</h2></div>
    <div v-for="(row, i) in rows" :key="i" class="row">
      <RouterLink v-for="r in row" :key="r.photo.src" :to="productPath(r)" class="room" :class="[`rod-${r.rod}`, `len-${r.wide}`]">
        <span class="frame"><Photo :photo="r.photo" alt="" :sizes="`(max-width: 40rem) 100vw, ${r.wide * 10}vw`" /></span>
        <span class="label"><b>{{ r.name }}</b><span class="num">{{ length(r.side) }}</span><span class="num price">{{ money(r.price) }}</span></span>
      </RouterLink>
    </div>
  </section>
</template>

<style scoped>
.rooms { margin-top: clamp(3rem, 7vw, 6rem); }
.wrap { margin-bottom: 1.5rem; }
.row { display: flex; }
.room { flex: var(--len) 1 0; min-width: 0; display: grid; text-decoration: none; background: var(--rod); color: var(--on); }
.frame { display: block; height: clamp(17rem, 33vw, 33rem); overflow: hidden; }
.frame img { width: 100%; height: 100%; object-fit: cover; transition: transform 380ms var(--out); }
.room:hover img { transform: scale(1.025); }
.label { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 1rem; padding: 0.875rem 1.25rem 1rem; }
.room:first-child .label { padding-left: var(--side); }
.label b { font-weight: 750; }
.room:hover b { text-decoration: underline; }
.price { margin-left: auto; font-weight: 750; }
@media (max-width: 40rem) { .row { flex-direction: column; } .frame { height: 78vw; } .label, .room:first-child .label { padding-inline: var(--side); } }
</style>
