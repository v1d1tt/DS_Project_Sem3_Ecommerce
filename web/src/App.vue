<script setup lang="ts">
import CompareBar from "./parts/CompareBar.vue";
import Messages from "./parts/Messages.vue";
import SiteFooter from "./parts/SiteFooter.vue";
import SiteHeader from "./parts/SiteHeader.vue";
import { waiting } from "./shop/page";
</script>

<template>
  <a class="skip" href="#main">Skip to the content</a>
  <div class="busy" :class="{ on: waiting }" role="progressbar" aria-label="Page is loading" :aria-hidden="!waiting"><span v-for="n in 10" :key="n" :class="`rod-${n}`"></span></div>
  <SiteHeader />
  <main id="main" tabindex="-1"><RouterView v-slot="{ Component, route }"><component :is="Component" :key="route.path" /></RouterView></main>
  <SiteFooter />
  <CompareBar />
  <Messages />
</template>

<style>
#app { display: flex; flex-direction: column; min-height: 100dvh; }
#main { flex: 1; }
#main:focus { outline: 0; box-shadow: none; }
</style>

<style scoped>
.busy { position: fixed; inset: 0 0 auto; z-index: 60; display: grid; grid-template-columns: repeat(10, 1fr); height: 5px; pointer-events: none; opacity: 0; transition: opacity var(--quick); }
.busy.on { opacity: 1; }
.busy span { background: var(--rod); transform: scaleX(0); transform-origin: 0 50%; }
.busy.on span { animation: grow 1.1s var(--out) infinite; }
.busy span:nth-child(2) { animation-delay: 60ms !important; } .busy span:nth-child(3) { animation-delay: 120ms !important; } .busy span:nth-child(4) { animation-delay: 180ms !important; }
.busy span:nth-child(5) { animation-delay: 240ms !important; } .busy span:nth-child(6) { animation-delay: 300ms !important; } .busy span:nth-child(7) { animation-delay: 360ms !important; }
.busy span:nth-child(8) { animation-delay: 420ms !important; } .busy span:nth-child(9) { animation-delay: 480ms !important; } .busy span:nth-child(10) { animation-delay: 540ms !important; }
@keyframes grow { 60%, 100% { transform: none; } }
</style>
