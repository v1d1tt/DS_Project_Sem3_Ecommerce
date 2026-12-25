<script setup lang="ts">
// The way to an account. When it is done, the shopper goes on where they were.
import { useRouter } from "vue-router";
import PageHead from "../parts/PageHead.vue";
import SignIn from "../parts/SignIn.vue";
import { myOrders } from "../shop/account";
import { account, onPrefs } from "../shop/prefs";
import { say } from "../shop/say";

const router = useRouter();
onPrefs(() => { if (account.value) void router.replace("/account"); });
function done(isNew: boolean) {
  say(`You are signed in as ${account.value}.${isNew && myOrders.value.length ? " Your orders from before are in your account." : ""}`);
  if (history.state.back) router.back();
  else void router.replace("/account");
}
</script>

<template>
  <div>
    <PageHead title="Sign in" line="Keep your orders together under your own name." low stairs />
    <div class="wrap split">
      <SignIn @done="done" />
      <aside aria-labelledby="about">
        <h2 id="about">A demo account</h2>
        <ul>
          <li>Your orders show only while you are signed in.</li>
          <li>The account stays in this browser. On another phone or computer you make a new one.</li>
          <li>This is a demo, so no server checks your password. Use one that you use nowhere else. We can't reset it.</li>
        </ul>
        <p>You need no account to buy. As a guest you find your settings and your data on <RouterLink to="/account">your account page</RouterLink>.</p>
        <p>Do you run the store? <RouterLink to="/manager">Sign in as the store manager</RouterLink>.</p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.split { display: grid; grid-template-columns: minmax(0, 27rem) minmax(0, 30rem); gap: 2.5rem clamp(2rem, 8vw, 8rem); align-items: start; margin-top: clamp(1.5rem, 3vw, 2.5rem); }
aside { display: grid; gap: 0.75rem; padding: 1.375rem; background: var(--ground-2); border-radius: var(--r); }
h2 { font-size: var(--t-5); }
ul { display: grid; gap: 0.5rem; padding-left: 1.125rem; list-style: square; }
li::marker { color: var(--soft); }
@media (max-width: 52rem) { .split { grid-template-columns: minmax(0, 1fr); } }
</style>
