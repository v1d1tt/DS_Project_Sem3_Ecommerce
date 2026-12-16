<script setup lang="ts">
import { ref } from "vue";
import { RouterLink, RouterView } from "vue-router";
import XrayPanel from "./xray/XrayPanel.vue";
import { lastRun, stepsOf } from "./xray/xray";
import { itemCount, notice, saveStatus, startError, startOver } from "./shop/session";

const sheetOpen = ref(false);

// "Reset saved session": forget the saved log, then reload to start empty.
const resetting = ref(false);
const resetFailed = ref("");
async function reset() {
  resetting.value = true;
  resetFailed.value = "";
  try {
    await startOver();
  } catch (err) {
    resetFailed.value = err instanceof Error ? err.message : String(err);
    resetting.value = false;
  }
}
</script>

<template>
  <a class="skip" href="#main">Skip to the shop</a>
  <div class="shell">
    <header class="top">
      <RouterLink to="/" class="mark" aria-label="Trie and True, home">
        <span class="mark-name">Trie &amp; True</span>
        <span class="mark-sub mono">myth &amp; history, indexed by hand</span>
      </RouterLink>
      <nav aria-label="Main">
        <RouterLink to="/">Shelf</RouterLink>
        <RouterLink to="/lab">Lab</RouterLink>
        <RouterLink to="/desk">Desk</RouterLink>
        <RouterLink to="/cart" class="cart-link" :aria-label="itemCount ? `Cart, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}` : 'Cart'">
          Cart<span v-if="itemCount" class="badge num" aria-hidden="true">{{ itemCount }}</span>
        </RouterLink>
      </nav>
    </header>
    <div v-if="startError" class="banner failed" role="alert">
      <p>Your saved cart and orders could not be loaded: {{ startError }}.</p>
      <button type="button" class="btn" :disabled="resetting" @click="reset">Reset saved session</button>
      <p v-if="resetFailed" class="note">The reset did not work: {{ resetFailed }}.</p>
    </div>
    <p v-else-if="notice" class="banner" role="status">{{ notice }}</p>
    <div class="body">
      <main id="main">
        <RouterView />
      </main>
      <aside class="side" :class="{ open: sheetOpen }" aria-label="X-ray">
        <button type="button" class="close" @click="sheetOpen = false">Close</button>
        <XrayPanel />
      </aside>
    </div>
    <footer class="foot">
      <p>A demo shop: prices, stock and orders are made up and nothing is charged. Your cart and orders stay in this browser.</p>
      <p v-if="saveStatus === 'blocked'" class="note" role="status">This browser blocks saving, so your cart will be lost when you close the tab.</p>
      <p v-else-if="saveStatus === 'write_failed'" class="note" role="status">Your last change was not saved in this browser. It will be lost if you close the tab.</p>
    </footer>
  </div>
  <button type="button" class="xray-fab mono" :aria-expanded="sheetOpen" @click="sheetOpen = !sheetOpen">
    X-ray<span v-if="lastRun" class="num"> · {{ stepsOf(lastRun) }} {{ stepsOf(lastRun) === 1 ? "step" : "steps" }}</span>
  </button>
</template>

<style scoped>
.skip { position: absolute; left: -999px; }
.skip:focus { left: 16px; top: 8px; background: var(--card); padding: 8px; z-index: 10; }
.shell { max-width: 1320px; margin: 0 auto; padding: 0 clamp(16px, 4vw, 40px); }
.top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); padding: 20px 0 16px; border-bottom: 1px solid var(--ink); }
.mark { text-decoration: none; display: grid; }
.mark-name { font-family: var(--serif); font-size: 28px; font-weight: 650; letter-spacing: -0.01em; }
.mark-sub { font-size: 12px; color: var(--ink-2); }
nav { display: flex; gap: 20px; }
nav a { text-decoration: none; color: var(--ink-2); padding: 6px 0; border-bottom: 2px solid transparent; }
nav a:hover { color: var(--ink); }
nav a.router-link-exact-active, nav a.router-link-active:not([href="/"]) { color: var(--ink); border-bottom-color: var(--ink); }
.badge { display: inline-block; margin-left: 6px; min-width: 1.6em; padding: 0 6px; border-radius: 999px; background: var(--ink); color: var(--paper); font-size: 12px; line-height: 1.6; text-align: center; }
.note { margin: 6px 0 0; color: var(--danger); }
.banner { margin: 16px 0 0; padding: 12px 16px; border: 1.5px solid var(--ink); border-radius: var(--r-2); background: var(--card); }
.banner.failed { border-color: var(--danger); display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
.banner.failed p { margin: 0; }
.banner.failed .note { flex-basis: 100%; }
.btn { border: 1.5px solid var(--ink); background: var(--card); color: var(--ink); padding: 8px 14px; border-radius: var(--r-2); cursor: pointer; }
.btn:active:not(:disabled) { transform: scale(0.97); }
.btn:disabled { border-color: var(--rule); color: var(--ink-3); cursor: default; }
.body { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 40px; padding: 28px 0 64px; }
main { min-height: 60dvh; min-width: 0; }
.side { position: sticky; top: 16px; align-self: start; }
.close, .xray-fab { display: none; }
.foot { border-top: 1px solid var(--rule); color: var(--ink-2); font-size: 14px; padding: 16px 0 32px; }

@media (max-width: 1040px) {
  .body { grid-template-columns: minmax(0, 1fr); }
  .side {
    position: fixed; inset: auto 0 0 0; z-index: 20; max-height: 78dvh; overflow: auto;
    padding: 12px; background: var(--paper); border-top: 1px solid var(--ink);
    box-shadow: 0 -8px 30px oklch(20% 0.02 260 / 0.18);
    transform: translateY(105%); transition: transform 260ms cubic-bezier(0.2, 0.7, 0.2, 1); visibility: hidden;
  }
  .side.open { transform: none; visibility: visible; }
  .close { display: block; margin: 0 0 8px auto; background: none; border: 1px solid var(--ink-3); border-radius: var(--r-1); padding: 4px 10px; cursor: pointer; }
  .xray-fab {
    display: block; position: fixed; right: 16px; bottom: max(16px, env(safe-area-inset-bottom)); z-index: 15;
    background: var(--ink); color: var(--paper); border: 0; border-radius: var(--r-2); padding: 12px 16px; font-size: 13px; cursor: pointer;
    box-shadow: var(--shadow);
  }
  .xray-fab:active { transform: scale(0.97); }
}

/* Phones: the name gets its own line and the nav sits under it, with 44 px tap targets. */
@media (max-width: 640px) {
  .top { flex-wrap: wrap; row-gap: 4px; padding-bottom: 0; }
  .mark-name { font-size: 24px; }
  nav { flex-basis: 100%; gap: 0; }
  nav a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 10px; }
  nav a:first-child { padding-left: 0; }
  .close { min-height: 44px; padding: 0 16px; }
  .xray-fab { min-height: 44px; }
}
</style>
