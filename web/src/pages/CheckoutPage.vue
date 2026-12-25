<script setup lang="ts">
// The checkout on one page: who, where, how, and the sum next to it. The store takes no money, so
// there is no field for a card.
import { computed, ref, shallowRef } from "vue";
import { useRouter } from "vue-router";
import AddressFields from "../cart/AddressFields.vue";
import DeliveryChoices from "../cart/DeliveryChoices.vue";
import PromoCode from "../cart/PromoCode.vue";
import Sums from "../cart/Sums.vue";
import { SAMPLE } from "../cart/address";
import { largest, standing } from "../cart/lines";
import Icon from "../parts/Icon.vue";
import PageHead from "../parts/PageHead.vue";
import Photo from "../parts/Photo.vue";
import { money, plural } from "../shop/format";
import type { Cart } from "../engine/types";
import { keepOrder } from "../shop/account";
import { buyer } from "../shop/prefs";
import { say } from "../shop/say";
import { apply, shop } from "../shop/store";

const router = useRouter();
/** The cart on its way to the store. It stays on the screen until the page of the order is there. */
const sent = shallowRef<Cart>();
const cart = computed(() => sent.value ?? shop.value?.cart);
const lines = computed(() => cart.value?.lines.filter((l) => l.qty > 0) ?? []);
const fields = ref<InstanceType<typeof AddressFields>>();
const note = ref("");
const refused = ref("");
function fill() {
  const typed = { ...buyer.value };
  buyer.value = { ...SAMPLE };
  fields.value!.reset();
  if (typed.name || typed.line1 || typed.email) say("The sample details replaced yours.", { name: "Undo", run: () => { buyer.value = typed; } });
}

async function place() {
  refused.value = "";
  if (!(await fields.value!.check())) return;
  sent.value = cart.value;
  try {
    const { email, ...address } = Object.fromEntries(Object.entries(buyer.value).map(([field, text]) => [field, text.trim()])) as typeof buyer.value;
    const next = await apply({ type: "place", at: Date.now(), email, address, note: note.value });
    const { number } = next.orders[0]!;
    keepOrder(number);
    await router.push({ path: `/orders/${number}`, state: { fresh: true } });
  } catch (error) {
    refused.value = (error as Error).message;
    sent.value = undefined;
  }
}
</script>

<template>
  <div>
    <PageHead v-if="shop && !lines.length" stairs title="Your cart is empty" line="Add something to your cart first, then come back here.">
      <p class="start"><RouterLink class="btn" to="/search">Browse all products</RouterLink></p>
    </PageHead>
    <template v-else>
      <PageHead :rod="lines.length ? largest(lines) : undefined" title="Checkout" low :row="lines.length ? standing(lines) : undefined" :pair="lines.length ? standing(lines, 2, 1.7) : undefined" />
      <form class="wrap split" novalidate @submit.prevent="place">
        <div class="main">
          <div class="demo">
            <p><strong>This is a demo store.</strong> Nothing is sold and no money is taken. What you type stays in this browser.</p>
            <button type="button" class="btn slim" @click="fill">Use sample details</button>
          </div>

          <section aria-labelledby="who">
            <h2 id="who">Delivery address</h2>
            <AddressFields ref="fields" />
          </section>

          <section aria-labelledby="how">
            <h2 id="how">Delivery method</h2>
            <DeliveryChoices v-if="cart" :cart="cart" />
            <details class="note"><summary class="link">Add a note for the driver</summary><textarea v-model="note" class="input" rows="3" maxlength="200" aria-label="Note for the driver"></textarea></details>
          </section>

          <section aria-labelledby="pay">
            <h2 id="pay">Payment</h2>
            <p class="pay"><Icon name="card" />Nothing to pay. This page has no card field, and you should never enter a card number in a demo store.</p>
          </section>
        </div>

        <aside class="side" aria-label="Your order">
          <div class="top"><h2>{{ plural(cart?.count ?? 0, "item") }}</h2><RouterLink to="/cart" class="link small">Edit cart</RouterLink></div>
          <ul>
            <li v-for="l in lines" :key="l.sku" :class="`rod-${l.size_class}`">
              <span class="pic"><Photo :photo="l.photo" alt="" sizes="56px" /></span>
              <p><strong>{{ l.name }}</strong><span class="soft">{{ [l.colour_name, l.size_name, l.qty > 1 ? `Qty ${l.qty}` : ""].filter(Boolean).join(", ") }}</span></p>
              <span class="num">{{ money(l.total) }}</span>
            </li>
          </ul>
          <div class="less" role="status"><p v-for="n in new Set(cart?.notices)" :key="n" class="wrong">{{ n }}</p></div>
          <PromoCode v-if="cart" :cart="cart" />
          <Sums v-if="cart" :sums="cart" :delivery="cart.delivery.find((d) => d.on)?.name ?? 'Delivery'" />
          <p v-if="refused" class="wrong" role="alert">{{ refused }}</p>
          <button type="submit" class="btn wide go" :disabled="Boolean(sent) || !lines.length">{{ sent ? "One moment" : "Place demo order" }}</button>
        </aside>
      </form>
    </template>
  </div>
</template>

<style scoped>
.start { margin-top: 1.25rem; }
.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(20rem, 25rem); gap: 0 clamp(2rem, 5vw, 5rem); align-items: start; margin-top: 2rem; }
.main { display: grid; gap: 2.5rem; max-width: 40rem; }
h2 { font-size: var(--t-5); margin-bottom: 1rem; }
.demo { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; padding: 1rem 1.125rem; background: var(--wash-5); border-radius: var(--r); }
.demo p { flex: 1 1 18rem; }
.note { margin-top: 0.75rem; }
.note summary { list-style: none; }
.note textarea { margin-top: 0.5rem; }
.pay { display: grid; grid-template-columns: auto 1fr; gap: 0.75rem; }
.side { position: sticky; top: 1.25rem; display: grid; gap: 1.25rem; padding: 1.375rem; background: var(--ground-2); border-radius: var(--r); }
.top { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
.side h2 { margin: 0; }
/* On a low window the list scrolls, so that the button stays in view. */
.side ul { display: grid; gap: 0.75rem; max-height: clamp(8rem, 100dvh - 26rem, 19rem); overflow-y: auto; }
.side li { display: grid; grid-template-columns: auto 1fr auto; gap: 0.75rem; align-items: center; }
.pic { width: 3.5rem; height: 3.5rem; padding: 0.25rem; background: var(--wash); border-radius: var(--r); }
.pic img { width: 100%; height: 100%; object-fit: contain; }
.side li p { display: grid; line-height: 1.3; font-size: var(--t-2); }
/* It is always there, so that a screen reader reads what comes into it. Empty, it takes no room. */
.less:empty { margin-top: -1.25rem; }
.side li > .num { font-weight: 700; }
.go { min-height: 3.5rem; font-size: var(--t-4); }
@media (max-width: 60rem) { .split { grid-template-columns: minmax(0, 1fr); } .main { max-width: none; } .side { position: static; margin-top: 2.5rem; margin-inline: calc(var(--side) * -1); padding: 1.5rem var(--side); border-radius: 0; } }
</style>
