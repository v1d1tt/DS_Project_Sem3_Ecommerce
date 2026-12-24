<script setup lang="ts">
import CheckoutHeader from "./parts/CheckoutHeader.vue";
import CompareBar from "./parts/CompareBar.vue";
import Messages from "./parts/Messages.vue";
import PageHead from "./parts/PageHead.vue";
import SiteFooter from "./parts/SiteFooter.vue";
import SiteHeader from "./parts/SiteHeader.vue";
import { broken, waiting } from "./shop/page";

const again = () => location.reload();
</script>

<template>
  <svg hidden><symbol id="stars"><path v-for="n in 5" :key="n" d="M8 .8l2.2 4.7 5.1.6-3.8 3.5 1 5L8 12.1 3.5 14.6l1-5L.7 6.1l5.1-.6z" :transform="`translate(${(n - 1) * 18})`" /></symbol></svg>
  <a class="skip" href="#main">Skip to the content</a>
  <div class="busy" :class="{ on: waiting }" role="progressbar" aria-label="Page is loading" :aria-hidden="!waiting"><span v-for="n in 10" :key="n" :class="`rod-${n}`"></span></div>
  <CheckoutHeader v-if="$route.name === 'checkout'" />
  <SiteHeader v-else />
  <main id="main" tabindex="-1"><PageHead v-if="broken" :rod="2" title="This page did not load" :line="broken"><p class="again"><button type="button" class="btn" @click="again">Try again</button></p></PageHead><RouterView v-else v-slot="{ Component, route }"><component :is="Component" :key="route.path" /></RouterView></main>
  <SiteFooter />
  <CompareBar />
  <Messages />
</template>

<style>
#app { display: flex; flex-direction: column; min-height: 100dvh; }
/* The footer starts under the window, so it does not move when the cart or the orders arrive. */
#main { flex: 1; min-height: calc(100dvh - 9rem); }
#main:focus { outline: 0; box-shadow: none; }
.again { margin-top: 1.25rem; }
/* See web/public/early.js. Photos of the wrong list do not load when they have no box. */
.asks [data-asks] { display: none !important; }

.busy { position: fixed; inset: 0 0 auto; z-index: 60; display: grid; grid-template-columns: repeat(10, 1fr); height: 5px; pointer-events: none; opacity: 0; transition: opacity var(--quick); }
.busy.on, .asks .busy { opacity: 1; }
.busy span { background: var(--rod); transform: scaleX(0); transform-origin: 0 50%; }
.busy.on span, .asks .busy span { animation: grow 1.1s var(--out) infinite; }
.busy span:nth-child(2) { animation-delay: 60ms !important; } .busy span:nth-child(3) { animation-delay: 120ms !important; } .busy span:nth-child(4) { animation-delay: 180ms !important; }
.busy span:nth-child(5) { animation-delay: 240ms !important; } .busy span:nth-child(6) { animation-delay: 300ms !important; } .busy span:nth-child(7) { animation-delay: 360ms !important; }
.busy span:nth-child(8) { animation-delay: 420ms !important; } .busy span:nth-child(9) { animation-delay: 480ms !important; } .busy span:nth-child(10) { animation-delay: 540ms !important; }
@keyframes grow { 60%, 100% { transform: none; } }
</style>
