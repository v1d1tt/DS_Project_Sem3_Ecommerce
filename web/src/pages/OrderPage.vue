<script setup lang="ts">
// One order: the thank-you page right after the checkout, and the place to track it later.
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import Sums from "../cart/Sums.vue";
import { countryName } from "../cart/address";
import { colourInfo, largest, standing } from "../cart/lines";
import StepRod from "../orders/StepRod.vue";
import { useAgain } from "../orders/again";
import { isOpen, sentenceOf, WORK_NAMES } from "../orders/steps";
import Ask from "../parts/Ask.vue";
import Icon from "../parts/Icon.vue";
import PageHead from "../parts/PageHead.vue";
import Photo from "../parts/Photo.vue";
import type { Step } from "../engine/types";
import { store } from "../shop/catalogue";
import { dateText, money, plural } from "../shop/format";
import { act } from "../shop/say";
import { myOrders, ownerOf } from "../shop/account";
import { account, manager } from "../shop/prefs";
import { shop } from "../shop/store";

const route = useRoute();
const number = computed(() => String(route.params.number));
const order = computed(() => myOrders.value.find((o) => o.number === number.value));
/** The order belongs to an account of this browser, and nobody is signed in. */
const locked = computed(() => !account.value && ownerOf(number.value) !== undefined);
/** The visitor comes from the checkout, and nothing has happened to the order since. */
const sent = ref(false);
onMounted(() => { sent.value = Boolean(history.state?.fresh); });
const fresh = computed(() => sent.value && order.value?.step === "placed");

const title = computed(() => (fresh.value && order.value ? `Thank you, ${order.value.address.name.split(" ")[0]}.` : `Order ${number.value}`));
const line = computed(() => {
  const o = order.value;
  if (!o) return "";
  return fresh.value ? `Order ${o.number} is placed. A real store would email a receipt to ${o.email}. This one sends no email.` : `Placed on ${dateText(o.at)}, ${plural(o.lines.reduce((n, l) => n + l.qty, 0), "item")}.`;
});
const move = (to: Step, done?: string) => act({ type: "step", number: order.value!.number, to, at: Date.now() }, done);
const next = computed(() => (order.value?.step === "return-asked" ? "returned" : order.value?.next.find((s) => s !== "cancelled" && s !== "return-asked")));
const again = useAgain();
const cancel = ref<InstanceType<typeof Ask>>();
const giveBack = ref<InstanceType<typeof Ask>>();
const print = () => window.print();
</script>

<template>
  <div>
    <PageHead v-if="!shop" :title="title" low />
    <PageHead v-else-if="locked" stairs title="Sign in to see this order" :line="`Order ${number} belongs to an account in this browser.`">
      <p class="start"><RouterLink class="btn" to="/sign-in">Sign in</RouterLink></p>
    </PageHead>
    <PageHead v-else-if="!order" stairs title="We can't find this order" :line="account ? `There is no order ${number} in your account.` : `There is no order ${number} in this browser. Orders stay in the browser you used to place them.`">
      <p class="start"><RouterLink class="btn" to="/orders">See my orders</RouterLink></p>
    </PageHead>
    <template v-else>
      <p class="wrap on-paper">{{ store.name }}, order {{ order.number }}, {{ dateText(order.at) }}</p>
      <PageHead :rod="largest(order.lines)" :title="title" :line="line" :row="standing(order.lines)" :pair="standing(order.lines, 2, 1.7)">
        <template v-if="!fresh" #title>Order <span class="whole">{{ order.number }}</span></template>
      </PageHead>
      <div class="wrap split">
        <div class="main">
          <section aria-labelledby="where">
            <h2 id="where" aria-live="polite">{{ sentenceOf(order) }}</h2>
            <StepRod :order="order" />
            <p v-if="next" class="play no-print"><span>Demo: move this order to the next step</span><button type="button" class="btn slim" @click="move(next)">{{ WORK_NAMES[next] }}</button><RouterLink v-if="manager" :to="`/manager?order=${order.number}`" class="link small">Open the store manager</RouterLink></p>
          </section>

          <section aria-labelledby="things">
            <h2 id="things">In this order</h2>
            <ul class="things">
              <li v-for="l in order.lines" :key="l.sku" :class="`rod-${l.size_class}`">
                <RouterLink class="pic" :to="colourInfo(l)" tabindex="-1" aria-hidden="true"><Photo :photo="l.photo" alt="" sizes="88px" /></RouterLink>
                <p><RouterLink :to="colourInfo(l)" class="tap"><strong>{{ l.name }}</strong></RouterLink><span>{{ [l.colour_name, l.size_name].filter(Boolean).join(", ") }}</span><span class="soft num">{{ l.qty }} × {{ money(l.price) }}</span></p>
                <RouterLink v-if="order.step === 'delivered'" class="link small" :to="{ path: `/p/${l.slug}`, hash: '#reviews' }">Write a review</RouterLink>
                <span class="num sum">{{ money(l.total) }}</span>
              </li>
            </ul>
          </section>
        </div>

        <aside class="side" aria-label="Order details">
          <Sums :sums="order" :delivery="order.delivery.name" />
          <div class="whole-part"><h3>Delivery address</h3><address>{{ order.address.name }}<br />{{ order.address.line1 }}<br /><template v-if="order.address.line2">{{ order.address.line2 }}<br /></template>{{ order.address.postcode }} {{ order.address.city }}<br /><template v-if="order.address.region">{{ order.address.region }}, </template>{{ countryName(order.address.country) }}</address></div>
          <div v-if="order.note"><h3>Note for the driver</h3><p>{{ order.note }}</p></div>
          <div class="do no-print">
            <button type="button" class="btn wide" @click="again(order.number)">Buy again</button>
            <button type="button" class="btn line wide" @click="print"><Icon name="print" :size="20" />Print receipt</button>
            <button v-if="order.can_cancel" type="button" class="btn line wide" @click="cancel!.open()">Cancel order</button>
            <button v-if="order.can_return" type="button" class="btn line wide" @click="giveBack!.open()">Return items</button>
            <button v-if="order.step === 'return-asked'" type="button" class="btn line wide" @click="move('delivered', 'The return is stopped. You keep the order.')">Cancel the return</button>
            <p v-if="order.can_return && order.return_until" class="hint">You can return it until {{ dateText(order.return_until) }}.</p>
            <p v-else-if="isOpen(order)" class="hint">You can return it within {{ store.returnsDays }} days of delivery.</p>
          </div>
        </aside>
      </div>
      <Ask ref="cancel" :title="`Cancel order ${order.number}?`" text="The items go back into stock. You can't undo this, but you can buy them again." yes="Cancel order" no="Keep it" @yes="move('cancelled', 'The order is cancelled.')" />
      <Ask ref="giveBack" :title="`Return order ${order.number}?`" text="A real store would email you a label for the post office, and refund you when the parcel arrives." yes="Start the return" no="Keep it" @yes="move('return-asked', 'The return is started.')" />
    </template>
  </div>
</template>

<style scoped>
.start { margin-top: 1.25rem; }
.whole { white-space: nowrap; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem); gap: 0 clamp(2rem, 5vw, 5rem); align-items: start; margin-top: 2rem; }
.main { display: grid; gap: 3rem; }
h2 { font-size: var(--t-6); margin-bottom: 1.25rem; }
h3 { font-size: var(--t-3); margin-bottom: 0.25rem; }
.play { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; margin-top: 1.75rem; padding: 0.875rem 1.125rem; background: var(--wash-5); border-radius: var(--r); font-weight: 600; }
.play .link { margin-left: auto; }
.things li { display: grid; grid-template-columns: auto 1fr auto auto; gap: 1.25rem; align-items: center; padding: 1rem 0; border-top: 1px solid var(--line); }
.things li:last-child { border-bottom: 1px solid var(--line); }
.things p { display: grid; }
.things a:not(.link) { text-decoration: none; }
.pic { width: 5.5rem; height: 5.5rem; padding: 0.5rem; background: var(--wash); border-radius: var(--r); }
.pic img { width: 100%; height: 100%; object-fit: contain; }
.sum { font-weight: 750; }
.side { display: grid; gap: 1.5rem; padding: 1.375rem; background: var(--ground-2); border-radius: var(--r); overflow-wrap: anywhere; }
address { font-style: normal; }
.do { display: grid; gap: 0.625rem; }
@media (max-width: 60rem) { .split { grid-template-columns: minmax(0, 1fr); } .side { margin-top: 2.5rem; margin-inline: calc(var(--side) * -1); padding: 1.5rem var(--side); border-radius: 0; } }
@media (max-width: 40rem) { .things li { grid-template-columns: auto 1fr auto; gap: 0.25rem 1rem; } .pic { grid-row: span 2; width: 4.75rem; height: 4.75rem; } .things .link { grid-column: 2 / -1; grid-row: 2; } .play .link { margin-left: 0; } }
.on-paper { display: none; }
@media print {
  .on-paper { display: block; padding-top: 1rem; font-weight: 700; }
  .whole-part, li { break-inside: avoid; }
}
</style>
