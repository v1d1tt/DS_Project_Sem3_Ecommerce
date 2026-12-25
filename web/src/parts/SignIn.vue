<script setup lang="ts">
// The demo sign-in of a shopper or of the store manager. It is for show: see docs/adr/0014-demo-sign-in.md.
import { computed, nextTick, ref, useId } from "vue";
import { MANAGER, checkManager, signIn, signUp, type Problems } from "../shop/account";
import { accounts, known } from "../shop/prefs";

const { manager } = defineProps<{ manager?: boolean }>();
const emit = defineEmits<{ done: [isNew: boolean] }>();

const id = useId();
const name = ref("");
const password = ref("");
const shown = ref(false);
const busy = ref(false);
const problems = ref<Problems>({});
const picked = ref<boolean>();
/** Without an account in this browser there is nothing to sign in to, so the form starts with a new one. */
const isNew = computed({ get: () => !manager && (picked.value ?? !accounts.value.length), set: (to) => { picked.value = to; problems.value = {}; } });

async function send() {
  // The first account must not turn the form around while the next page loads.
  picked.value = isNew.value;
  busy.value = true;
  const found = await (manager ? checkManager : isNew.value ? signUp : signIn)(name.value, password.value);
  busy.value = false;
  problems.value = found ?? {};
  if (!found) { emit("done", isNew.value); return; }
  await nextTick();
  document.getElementById(`${id}-${found.name ? "name" : "password"}`)?.focus();
}
function fill() {
  name.value = MANAGER.name;
  password.value = MANAGER.password;
  problems.value = {};
}
</script>

<template>
  <form novalidate @submit.prevent="send">
    <div v-if="manager" class="demo">
      <p>This is a demo store, so everyone can run it. The user name is <strong>{{ MANAGER.name }}</strong> and the password is <strong>{{ MANAGER.password }}</strong>.</p>
      <button type="button" class="btn slim" @click="fill">Fill it in</button>
    </div>
    <fieldset v-else>
      <legend class="hide">Do you have an account?</legend>
      <label :class="{ on: !isNew }"><input v-model="isNew" type="radio" name="way" :value="false" />I have an account</label>
      <label :class="{ on: isNew }"><input v-model="isNew" type="radio" name="way" :value="true" />I am new here</label>
    </fieldset>
    <div class="field">
      <label :for="`${id}-name`">User name</label>
      <input :id="`${id}-name`" v-model="name" class="input" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" :aria-invalid="problems.name ? true : undefined" :aria-describedby="problems.name && `${id}-name-e`" />
      <p v-if="problems.name" :id="`${id}-name-e`" class="wrong">{{ problems.name }}</p>
    </div>
    <div class="field">
      <label :for="`${id}-password`">Password</label>
      <input :id="`${id}-password`" v-model="password" class="input" :type="shown ? 'text' : 'password'" :autocomplete="isNew ? 'new-password' : 'current-password'" :aria-invalid="problems.password ? true : undefined" :aria-describedby="problems.password || isNew ? `${id}-password-e` : undefined" />
      <button type="button" class="link small" @click="shown = !shown">{{ shown ? "Hide password" : "Show password" }}</button>
      <p v-if="problems.password || isNew" :id="`${id}-password-e`" :class="problems.password ? 'wrong' : 'hint'">{{ problems.password ?? "8 characters or more." }}</p>
    </div>
    <button type="submit" class="btn" :disabled="!known || busy">{{ busy ? "One moment" : isNew ? "Create account" : "Sign in" }}</button>
  </form>
</template>

<style scoped>
form { display: grid; gap: 1.25rem; max-width: 27rem; }
.demo { display: grid; gap: 0.75rem; justify-items: start; padding: 1rem 1.125rem; background: var(--wash-5); border-radius: var(--r); }
fieldset { display: grid; grid-template-columns: 1fr 1fr; border: 2px solid var(--ink); border-radius: var(--r); }
fieldset label { position: relative; display: grid; place-items: center; min-height: 3rem; padding: 0.25rem 0.5rem; font-weight: 650; text-align: center; line-height: 1.2; cursor: pointer; }
fieldset label:hover { background: var(--ground-2); }
fieldset .on, fieldset .on:hover { background: var(--ink); color: #fff; }
fieldset label:has(:focus-visible) { outline: 3px solid var(--ink); outline-offset: 4px; }
fieldset input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
/* The button stands at the end of the line of its label, and after the field for the keyboard. */
.field { grid-template-columns: 1fr auto; align-items: center; }
.field .input, .field p { grid-column: 1 / -1; }
.field .link { grid-area: 1 / 2; }
.btn { min-height: 3.25rem; }
.btn.slim { min-height: var(--tap); }
</style>
