<script setup lang="ts">
// Ratings and reviews. The shop is a demonstration, so the page says that its reviews are samples.
import { computed, nextTick, ref, type Ref } from "vue";
import Stars from "../parts/Stars.vue";
import { ratingsOf } from "./facts";
import type { Card } from "../engine/types";
import type { ProductDetail } from "../shop/product";
import { dateText, plural, rich } from "../shop/format";
import { account } from "../shop/prefs";
import { act } from "../shop/say";
import { shop } from "../shop/store";

const { card, detail } = defineProps<{ card: Card; detail: ProductDetail }>();
const mine = computed(() => shop.value?.reviews.find((r) => r.item === card.item) ?? null);
const ratings = computed(() => ratingsOf(detail.ratings, mine.value?.stars));
const most = computed(() => Math.max(1, ...ratings.value.counts));
const FITS = { smaller: "Smaller than expected", expected: "Size as expected", larger: "Larger than expected" } as const;

const open = ref(false);
const form = ref({ stars: 0, fit: "expected" as keyof typeof FITS, title: "", text: "", name: "" });
const problem = ref("");
const opener = ref<HTMLElement>();
const own = ref<HTMLElement>();
async function send() {
  const f = form.value;
  if (!f.stars) { problem.value = "Choose a star rating."; return; }
  if (!f.text.trim()) { problem.value = "Write one or two sentences."; return; }
  problem.value = "";
  const done = await act({ type: "review", item: card.item, at: Date.now(), ...f, title: f.title.trim(), text: f.text.trim(), name: f.name.trim() || account.value || "You" }, "Your review is on the page. Only this browser can see it.");
  if (!done) return;
  open.value = false;
  await focusOn(own);
}
async function remove() {
  if (await act({ type: "remove-review", item: card.item }, "Your review was deleted.")) await focusOn(opener);
}
/** The button that had the focus is gone, so the focus moves to what took its place. */
async function focusOn(part: Ref<HTMLElement | undefined>) {
  await nextTick();
  part.value?.focus();
}
</script>

<template>
  <section id="reviews" class="reviews" aria-labelledby="reviews-title">
    <div class="sum">
      <h2 id="reviews-title">Reviews</h2>
      <p class="big num">{{ ratings.average.toFixed(1) }}</p>
      <Stars :rating="ratings.average" :size="22" />
      <p class="num">{{ plural(ratings.all, "rating") }}</p>
      <table>
        <caption class="hide">How many people gave each number of stars</caption>
        <tbody>
          <tr v-for="n in [5, 4, 3, 2, 1]" :key="n">
            <th scope="row" class="num">{{ n }}<span class="hide"> stars</span></th>
            <td class="bar"><svg width="100%" height="12" aria-hidden="true"><rect class="ground" width="100%" height="12" rx="2" /><rect v-if="ratings.counts[n - 1]" :width="`${(ratings.counts[n - 1]! / most) * 100}%`" height="12" rx="2" /></svg></td>
            <td class="num">{{ ratings.counts[n - 1] }}</td>
          </tr>
        </tbody>
      </table>
      <p class="hint">This is a demo store. We wrote these sample reviews and ratings to show how the page works.</p>
      <button v-if="!mine" ref="opener" type="button" class="btn line" :aria-expanded="open" @click="open = !open">Write a review</button>
    </div>

    <div class="list">
      <form v-if="open && !mine" novalidate @submit.prevent="send">
        <fieldset class="give"><legend class="label">Your rating</legend>
          <label v-for="n in 5" :key="n" :class="{ on: form.stars >= n }"><input v-model="form.stars" class="hide" type="radio" name="stars" :value="n" /><svg width="34" height="34" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .8l2.2 4.7 5.1.6-3.8 3.5 1 5L8 12.1 3.500 14.600l1-5L.7 6.100l5.100-.6z" /></svg><span class="hide">{{ plural(n, "star") }}</span></label>
        </fieldset>
        <div class="field"><label for="r-fit">Is the size what you expected?</label><select id="r-fit" v-model="form.fit" class="input"><option v-for="(text, id) in FITS" :key="id" :value="id">{{ text }}</option></select></div>
        <div class="field"><label for="r-title">Title</label><input id="r-title" v-model="form.title" class="input" maxlength="60" /></div>
        <div class="field"><label for="r-text">What do you like, and what not?</label><textarea id="r-text" v-model="form.text" class="input" rows="4" maxlength="600"></textarea></div>
        <div class="field"><label for="r-name">Your name</label><input id="r-name" v-model="form.name" class="input" maxlength="40" autocomplete="given-name" /></div>
        <p v-if="problem" class="wrong" role="alert">{{ problem }}</p>
        <button type="submit" class="btn">Post review</button>
      </form>

      <article v-if="mine" ref="own" class="mine" tabindex="-1">
        <Stars :rating="mine.stars" /><h3>{{ mine.title || "Your review" }}</h3>
        <p>{{ mine.text }}</p>
        <p class="by">{{ mine.name }}, {{ dateText(mine.at) }}. {{ FITS[mine.fit] }}. <button type="button" class="link" @click="remove">Delete my review</button></p>
      </article>
      <article v-for="r in detail.reviews" :key="r.title">
        <Stars :rating="r.stars" /><h3>{{ r.title }}</h3>
        <p>{{ rich(r.text) }}</p>
        <p class="by">{{ r.name }}, {{ dateText(Date.parse(`${r.date}T12:00:00`)) }}. {{ FITS[r.fit] }}.</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.reviews { display: grid; grid-template-columns: 17rem minmax(0, 1fr); gap: 2rem 4rem; scroll-margin-top: 1.5rem; }
.sum { display: grid; gap: 0.375rem; align-content: start; justify-items: start; }
.big { font-size: 4rem; font-weight: 800; line-height: 1; letter-spacing: -0.03em; margin-top: 0.5rem; }
table { width: 100%; margin: 0.75rem 0; }
th { width: 1.25rem; text-align: left; font-weight: 650; }
td:last-child { width: 2.25rem; text-align: right; color: var(--soft); }
.bar { padding-inline: 0.375rem; }
.ground { fill: var(--ground-2); }
rect { fill: var(--ink); }
.sum .btn { margin-top: 0.75rem; }
/* Two columns when there is room for two lines of a good length. */
.list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(24rem, 100%), 1fr)); gap: 0 4rem; align-content: start; }
form, .mine { grid-column: 1 / -1; }
article { display: grid; gap: 0.375rem; align-content: start; justify-items: start; padding: 1.5rem 0; border-top: 1px solid var(--line); max-width: 34rem; }
.by { font-size: var(--t-2); color: var(--soft); }
.mine { background: var(--wash); padding: 1.25rem !important; border: 0; border-radius: var(--r); margin-bottom: 1.5rem; max-width: none; }
.mine .by { color: var(--ink); }
form { display: grid; gap: 1rem; justify-items: start; max-width: 36rem; padding: 1.25rem; margin-bottom: 1rem; background: var(--ground-2); border-radius: var(--r); }
.field { width: 100%; }
.give { display: flex; align-items: center; }
.give legend { margin-bottom: 0.25rem; }
.give label { padding: 0.25rem; cursor: pointer; }
.give path { fill: var(--line-2); transition: fill var(--quick); }
.give .on path, .give:hover label:has(~ label:hover) path, .give label:hover path { fill: var(--ink); }
.give label:has(:focus-visible) { outline: 3px solid var(--ink); }
@media (max-width: 52rem) { .reviews { grid-template-columns: minmax(0, 1fr); } }
</style>
