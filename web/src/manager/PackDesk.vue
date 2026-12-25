<script setup lang="ts">
// The packing desk. One order lies on it, next to the box it goes in. When it is done, the next one comes.
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { countryName } from "../cart/address";
import { colourInfo, largest } from "../cart/lines";
import type { Order, Step } from "../engine/types";
import { WORK_NAMES } from "../orders/steps";
import Ask from "../parts/Ask.vue";
import PageHead from "../parts/PageHead.vue";
import Photo from "../parts/Photo.vue";
import { dayText, plural, sizeText, timeText, weight } from "../shop/format";
import { ownerOf } from "../shop/account";
import { act } from "../shop/say";
import BoxDrawing from "./BoxDrawing.vue";
import { boxFor, weightOf } from "./boxes";
import { desk, piles, readDesk } from "./desk";

const route = useRoute();
/** The number of the order on the desk. The page of an order links to here with its number. */
const chosen = ref(String(route.query.order ?? ""));
const groups = computed(() => (desk.value ? piles(desk.value) : []));
const order = computed(() => { const all = groups.value.flatMap((g) => g.orders); return all.find((o) => o.number === chosen.value) ?? all[0]; });
const group = computed(() => groups.value.find((g) => g.orders.includes(order.value!)));
const owner = computed(() => order.value && ownerOf(order.value.number));
const box = computed(() => (order.value ? boxFor(order.value.lines) : null));
const heavy = computed(() => (order.value ? weightOf(order.value.lines) : null));
const things = (o: Order) => o.lines.reduce((n, l) => n + l.qty, 0);

const DONE: Partial<Record<Step, string>> = { packed: "is packed", sent: "is on its way", arriving: "is out for delivery", delivered: "is delivered", cancelled: "is cancelled", returned: "is refunded" };
const next = computed(() => order.value?.next.find((s) => s !== "cancelled" && s !== "return-asked"));
async function move(to: Step) {
  const { number } = order.value!;
  const pile = group.value!.orders;
  const at = pile.findIndex((o) => o.number === number);
  const after = pile[at + 1] ?? pile[at - 1];
  if (!(await act({ type: "step", number, to, at: Date.now() }, `${number} ${DONE[to]}.`))) return;
  await readDesk();
  chosen.value = after?.number ?? "";
}
function take(o: Order) {
  chosen.value = o.number;
  document.getElementById("bench")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
const cancel = ref<InstanceType<typeof Ask>>();
</script>

<template>
  <div v-if="order">
    <section id="bench" class="bench" :class="`rod-${largest(order.lines)}`" aria-labelledby="on-desk">
      <div class="wrap">
        <div class="text">
          <p class="num place">{{ group!.name }}, {{ group!.orders.indexOf(order) + 1 }} of {{ group!.orders.length }}</p>
          <h1 id="on-desk"><span class="hide">Order </span>{{ order.number }}</h1>
          <p class="who">{{ plural(things(order), "item") }} for {{ order.address.name }}, {{ order.address.city }}<br />{{ order.delivery.name }}, due by {{ dayText(order.promise[1]) }}</p>
          <p class="do">
            <button v-if="next" type="button" class="btn" @click="move(next)">{{ WORK_NAMES[next] }}</button>
            <button v-if="order.next.includes('cancelled')" type="button" class="link" @click="cancel!.open()">Cancel order</button>
          </p>
        </div>
        <Transition name="belt" mode="out-in">
          <figure :key="order.number">
            <BoxDrawing :lines="order.lines" :box="box" />
            <figcaption class="num">
              <strong>{{ box ? box.name : "No box" }}</strong>
              <span>{{ box ? sizeText({ ...box, g: null }) : "Too large for our boxes, so it ships as it is" }}<template v-if="heavy">, {{ weight(heavy) }} in total</template></span>
            </figcaption>
          </figure>
        </Transition>
      </div>
    </section>

    <div class="wrap split">
      <div class="list">
        <h2>Contents</h2>
        <ul>
          <li v-for="l in order.lines" :key="l.sku" :class="`rod-${l.size_class}`">
            <span class="pic"><Photo :photo="l.photo" alt="" sizes="80px" /></span>
            <span class="num qty">{{ l.qty }} ×</span>
            <p><RouterLink :to="colourInfo(l)">{{ l.name }}</RouterLink><span>{{ [l.colour_name, l.size_name].filter(Boolean).join(", ") }}</span><span class="soft num small">{{ sizeText(l.size) }}</span></p>
          </li>
        </ul>
        <div class="to">
          <div><h3>Label</h3><address>{{ order.address.name }}<br />{{ order.address.line1 }}<br /><template v-if="order.address.line2">{{ order.address.line2 }}<br /></template>{{ [order.address.city, order.address.region].filter(Boolean).join(", ") }} {{ order.address.postcode }}<br />{{ countryName(order.address.country) }}</address></div>
          <div><h3>Placed</h3><p>{{ timeText(order.at) }}</p><p class="soft small">{{ order.sample ? "Sample order." : owner ? `Your own order, from the account ${owner}.` : "Your own order." }}</p></div>
          <div v-if="order.note"><h3>Note for the driver</h3><p>{{ order.note }}</p></div>
        </div>
      </div>

      <nav class="queue" aria-label="Orders">
        <section v-for="g in groups" :key="g.name">
          <h2>{{ g.name }} <span class="num soft">{{ g.orders.length }}</span></h2>
          <ul v-if="g.orders.length">
            <li v-for="o in g.orders" :key="o.number">
              <button type="button" :class="{ on: o === order }" :aria-current="o === order || undefined" @click="take(o)">
                <span class="num number">{{ o.number }}</span>
                <span class="name">{{ o.address.name }}</span>
                <span class="num day">{{ dayText(o.promise[1]) }}</span>
                <span class="soft small more">{{ plural(things(o), "item") }}<template v-if="o.delivery.id === 'express'">, express</template><template v-if="!o.sample">, yours</template></span>
              </button>
            </li>
          </ul>
          <p v-else class="soft small">{{ g.empty }}</p>
        </section>
      </nav>
    </div>
    <Ask ref="cancel" :title="`Cancel ${order.number}?`" text="The items go back into stock. This can't be undone." yes="Cancel order" no="Keep it" @yes="move('cancelled')" />
  </div>
  <PageHead v-else :rod="5" title="All orders are delivered" line="No order waits here. A new order comes when somebody uses the checkout." low />
</template>

<style scoped>
.bench { background: var(--rod); color: var(--on); transition: background var(--move); overflow: hidden; }
.bench .wrap { display: grid; grid-template-columns: minmax(17rem, 1fr) minmax(0, 1.5fr); gap: 2rem; min-height: 22rem; }
.text { align-self: center; padding-block: 1.75rem; }
.place { font-weight: 650; }
h1 { font-size: clamp(2.5rem, 1.5rem + 4vw, 4.75rem); font-weight: 800; letter-spacing: -0.03em; line-height: 1; white-space: nowrap; }
.who { margin-top: 0.75rem; font-size: var(--t-4); overflow-wrap: anywhere; }
.do { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; margin-top: 1.5rem; }
.do .btn { min-width: 9rem; border-color: var(--ink); }
.rod-7 .do .btn { background: #fff; color: var(--ink); }
figure { display: grid; grid-template-rows: minmax(0, 1fr) auto; min-width: 0; padding-top: 1.75rem; }
figcaption { display: flex; flex-wrap: wrap; gap: 0 0.75rem; justify-content: center; padding: 0.875rem 0; border-top: 2px solid currentcolor; font-size: var(--t-2); }
.belt-leave-active { transition: transform 160ms cubic-bezier(0.7, 0, 0.84, 0), opacity 160ms; }
.belt-enter-active { transition: transform 300ms var(--out), opacity 160ms; }
.belt-leave-to { transform: translateX(-6rem); opacity: 0; }
.belt-enter-from { transform: translateX(8rem); opacity: 0; }

.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(18rem, 25rem); gap: 2.5rem clamp(2rem, 6vw, 6rem); align-items: start; margin-top: 2.5rem; }
h2 { font-size: var(--t-4); margin-bottom: 0.5rem; }
.list li { display: grid; grid-template-columns: 5rem auto 1fr; gap: 1.25rem; align-items: center; padding: 0.875rem 0; border-top: 1px solid var(--line); }
.list li:last-child { border-bottom: 1px solid var(--line); }
.pic { height: 5rem; padding: 0.5rem; background: var(--wash); border-radius: var(--r); }
.pic img { width: 100%; height: 100%; object-fit: contain; }
.qty { font-weight: 750; font-size: var(--t-4); }
.list p { display: grid; }
.list a { font-weight: 700; justify-self: start; }
.to { display: flex; flex-wrap: wrap; gap: 1.5rem 4rem; margin-top: 2rem; overflow-wrap: anywhere; }
.to p { display: block; }
.to h3 { font-size: var(--t-3); margin-bottom: 0.25rem; }
address { font-style: normal; }

.queue { display: grid; gap: 2rem; }
.queue li + li { border-top: 1px solid var(--line); }
.queue button { display: grid; grid-template-columns: 5.25rem minmax(0, 1fr) auto; gap: 0 0.75rem; width: calc(100% + 1.5rem); margin-inline: -0.75rem; padding: 0.625rem 0.75rem; border-radius: var(--r); line-height: 1.35; }
.queue button:hover { background: var(--ground-2); }
.queue .on, .queue .on:hover { background: var(--ink); color: #fff; }
.queue .on .soft { color: inherit; }
.number, .name { font-weight: 700; }
.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.day { font-size: var(--t-2); }
.more { grid-column: 2 / -1; }

@media (max-width: 60rem) { .split { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 48rem) {
  .bench .wrap { grid-template-columns: minmax(0, 1fr); gap: 0; min-height: 0; }
  .text { padding-block: 1.25rem 0; }
  figure { padding-top: 1.75rem; }
  .list li { grid-template-columns: 4.5rem auto 1fr; gap: 0.875rem; }
  .pic { height: 4.5rem; }
}
</style>
