<script setup lang="ts">
// Everything that the browser knows about this visitor, in one place: to look at, change, download or delete.
import { computed, ref } from "vue";
import AddressFields from "../cart/AddressFields.vue";
import { isOpen } from "../orders/steps";
import Ask from "../parts/Ask.vue";
import Icon from "../parts/Icon.vue";
import SpaceFields from "../parts/SpaceFields.vue";
import TextPage from "../parts/TextPage.vue";
import { length, plural } from "../shop/format";
import { myOrders, signOut } from "../shop/account";
import { account, bodyHeight, buyer, dotsPerMm, space, units } from "../shop/prefs";
import { say } from "../shop/say";
import { cartCount, engine, forgetAll, shop } from "../shop/store";

const PARTS = [{ id: "lists", name: "Orders and lists" }, { id: "measures", name: "Your measurements" }, { id: "address", name: "Your address" }, { id: "data", name: "Your data" }];
const lists = computed(() => {
  const s = shop.value;
  const orders = myOrders.value;
  const open = orders.filter(isOpen).length;
  return [
    { name: "Orders", to: "/orders", text: orders.length ? `${plural(orders.length, "order")}${open ? `, ${open} on the way` : ""}` : "None yet" },
    { name: "Cart", to: "/cart", text: cartCount.value ? plural(cartCount.value, "item") : "Empty" },
    { name: "Saved", to: "/saved", text: s?.saved.length ? plural(s.saved.length, "product") : "None yet" },
    { name: "Compare", to: "/compare", text: s?.compare.length ? plural(s.compare.length, "product") : "Nothing to compare" },
  ];
});

function leave() {
  signOut();
  say("You are signed out. Your cart and saved items stay in this browser.");
}
const height = (event: Event) => { bodyHeight.value = Number((event.target as HTMLInputElement).value); };
/** Runs a button that needs the engine or the storage, and says when that did not work. */
const run = (work: () => Promise<void>) => work().catch((error: unknown) => { say((error as Error).message, undefined, "bad"); });
async function download() {
  const kept = JSON.parse(await (await engine()).save()) as unknown;
  const text = JSON.stringify({ account: account.value, shop: kept, address: buyer.value, units: units.value, space: space.value, height: bodyHeight.value, screen: dotsPerMm.value }, null, 2);
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: "yardstick-data.json" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
const ask = ref<InstanceType<typeof Ask>>();
</script>

<template>
  <TextPage title="Account" :line="`${account ? `Signed in as ${account}` : 'You are a guest'}. Everything about you stays in this browser.`" :parts="PARTS">
    <template #head>
      <p class="sign"><button v-if="account" type="button" class="btn line" @click="leave">Sign out</button><RouterLink v-else to="/sign-in" class="btn">Sign in</RouterLink></p>
    </template>
    <section id="lists" class="prose">
      <h2>Orders and lists</h2>
      <ul class="lists">
        <li v-for="l in lists" :key="l.name"><RouterLink :to="l.to"><strong>{{ l.name }}</strong><span class="num soft">{{ l.text }}</span><Icon name="right" :size="20" /></RouterLink></li>
      </ul>
    </section>

    <section id="measures" class="prose">
      <h2>Your measurements</h2>
      <fieldset class="units">
        <legend class="label">Units</legend>
        <label><input v-model="units" type="radio" value="cm" /> Centimetres</label>
        <label><input v-model="units" type="radio" value="in" /> Inches</label>
      </fieldset>
      <div>
        <p class="label">Your free space</p>
        <SpaceFields v-model="space" />
        <p class="hint">Every product page tells you if it fits. <RouterLink to="/fit">Plan a space</RouterLink></p>
      </div>
      <label class="height"><span class="label">Your height</span><input type="range" min="1000" max="2100" :step="units === 'cm' ? 10 : 25.4" :value="bodyHeight" @input="height" /><output class="num">{{ length(bodyHeight) }}</output></label>
      <div>
        <p class="label">Your screen</p>
        <p v-if="dotsPerMm">Measured. Small products can show at real size. <button type="button" class="link" @click="dotsPerMm = null">Measure again</button></p>
        <p v-else>Not measured yet. Open a small product, press Real size and hold a bank card against the screen.</p>
      </div>
    </section>

    <section id="address" class="prose">
      <h2>Your address</h2>
      <p class="hint">Checkout fills it in for you. It never leaves this device.</p>
      <AddressFields />
    </section>

    <section id="data" class="prose">
      <h2>Your data</h2>
      <p>Download everything as one file, or delete it all and start fresh.</p>
      <p class="do"><button type="button" class="btn line" @click="run(download)">Download my data</button><button type="button" class="btn line" @click="ask!.open()">Delete everything</button></p>
    </section>
    <Ask ref="ask" title="Delete everything?" text="This deletes the orders, cart, saved items, reviews, address, measurements and accounts in this browser for good." yes="Delete everything" no="Keep it" @yes="run(forgetAll)" />
  </TextPage>
</template>

<style scoped>
.sign { margin-top: 1.25rem; }
.lists { border-bottom: 1px solid var(--line); }
.lists a { display: grid; grid-template-columns: 8rem 1fr auto; align-items: center; gap: 1rem; min-height: 3.5rem; border-top: 1px solid var(--line); text-decoration: none; }
.lists a:hover strong { text-decoration: underline; }
.label { margin-bottom: 0.375rem; }
#measures { gap: 1.5rem; }
.units { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; }
.units label { display: flex; align-items: center; gap: 0.5rem; min-height: var(--tap); }
.units input { width: 1.125rem; height: 1.125rem; }
.hint { margin-top: 0.5rem; }
.height { display: grid; grid-template-columns: minmax(10rem, 20rem) auto; gap: 0 1rem; align-items: center; justify-content: start; }
.height .label { grid-column: 1 / -1; }
output { font-weight: 700; }
.do { display: flex; flex-wrap: wrap; gap: 0.75rem; }
</style>
