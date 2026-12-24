<script setup lang="ts">
// What sells: the last 30 days, by day, by department and by product.
import { computed } from "vue";
import PageHead from "../parts/PageHead.vue";
import Photo from "../parts/Photo.vue";
import { department } from "../shop/catalogue";
import { floor, placed } from "../shop/shelf";
import DayChart from "./DayChart.vue";
import { desk } from "./desk";
import { compared, dollars, lastDays } from "./sums";

const d = computed(() => desk.value!);
const week = computed(() => lastDays(d.value.days, 7));
const sum = computed(() => d.value.days.reduce((all, day) => ({ orders: all.orders + day.orders, units: all.units + day.units, revenue: all.revenue + day.revenue }), { orders: 0, units: 0, revenue: 0 }));
/** The best sellers of the month stand in the head. */
const best = computed(() => d.value.top.slice(0, 7).map((t) => placed(t.card)));
const rod = computed(() => Math.max(...d.value.top.slice(0, 7).map((t) => t.card.size_class)));
const most = computed(() => Math.max(1, ...d.value.departments.map((x) => x.revenue)));
</script>

<template>
  <div>
    <PageHead :rod="rod" :title="`${dollars(week.now)} in the last 7 days`" :line="compared(week.percent)" low :row="floor(best, 5, 4.4)" :pair="floor(best, 2, 1.7)" />
    <div class="wrap sales">
      <section aria-label="Sales of each day">
        <dl class="num">
          <div><dt>Sales in 30 days</dt><dd>{{ dollars(sum.revenue) }}</dd></div>
          <div><dt>Orders</dt><dd>{{ sum.orders.toLocaleString("en-US") }}</dd></div>
          <div><dt>Things</dt><dd>{{ sum.units.toLocaleString("en-US") }}</dd></div>
          <div><dt>One order on average</dt><dd>{{ dollars(sum.revenue / Math.max(1, sum.orders)) }}</dd></div>
        </dl>
        <DayChart :days="d.days" :last="7" />
        <p class="hint">These sales are made up. Your own orders count from the moment you place them. Before codes and delivery.</p>
      </section>

      <div class="two">
        <section aria-labelledby="by-department">
          <h2 id="by-department">Departments</h2>
          <table>
            <thead class="hide"><tr><th scope="col">Department</th><th scope="col">Share</th><th scope="col">Sales in 30 days</th></tr></thead>
            <tbody>
              <tr v-for="x in d.departments" :key="x.id">
                <th scope="row"><RouterLink :to="`/d/${x.id}`" class="tap">{{ department(x.id)?.short ?? x.name }}</RouterLink></th>
                <td class="bar"><svg width="100%" height="20" aria-hidden="true"><rect :width="`${Math.max(0.5, (x.revenue / most) * 100)}%`" height="20" rx="3" /></svg></td>
                <td class="num">{{ dollars(x.revenue) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section aria-labelledby="best">
          <h2 id="best">Best sellers</h2>
          <ol>
            <li v-for="t in d.top" :key="t.card.item" :class="`rod-${t.card.size_class}`">
              <span class="pic"><Photo :photo="t.card.colours[t.card.colour]!.photo" alt="" sizes="56px" /></span>
              <RouterLink :to="`/p/${t.card.slug}`" class="tap">{{ t.card.name }}</RouterLink>
              <span class="num sold">{{ t.units }} sold</span>
              <span class="num soft small">{{ dollars(t.revenue) }}</span>
            </li>
          </ol>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sales { display: grid; gap: clamp(2.5rem, 5vw, 4rem); margin-top: 2.5rem; }
dl { display: flex; flex-wrap: wrap; gap: 0.75rem 3rem; margin-bottom: 2rem; }
dt { font-size: var(--t-2); color: var(--soft); }
dd { margin: 0; font-size: var(--t-5); font-weight: 750; }
.hint { margin-top: 1rem; }
.two { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 3rem clamp(2rem, 6vw, 6rem); align-items: start; }
.two h2 { margin-bottom: 1rem; }
table { width: 100%; }
th, td { padding: 0.3125rem 0; font-weight: 400; }
th { text-align: left; font-weight: 650; white-space: nowrap; padding-right: 1.25rem; }
th a { text-decoration: none; }
th a:hover { text-decoration: underline; }
td:last-child { text-align: right; font-weight: 700; padding-left: 1rem; }
.bar { width: 100%; }
.bar rect { fill: var(--ink); }
li { display: grid; grid-template-columns: 3.5rem minmax(0, 1fr) auto; gap: 0 1rem; align-items: center; padding: 0.5rem 0; border-top: 1px solid var(--line); }
li:last-child { border-bottom: 1px solid var(--line); }
.pic { grid-row: span 2; height: 3.5rem; padding: 0.375rem; background: var(--wash); border-radius: var(--r); }
.pic img { width: 100%; height: 100%; object-fit: contain; }
li a { grid-row: span 2; font-weight: 650; text-decoration: none; }
li a:hover { text-decoration: underline; }
.sold { font-weight: 700; text-align: right; align-self: end; }
li .small { text-align: right; align-self: start; }
@media (max-width: 60rem) { .two { grid-template-columns: minmax(0, 1fr); } }
</style>
