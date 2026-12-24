<script setup lang="ts">
// The tokens of tokens.css and what base.css makes of the plain elements.
import { store } from "../shop/catalogue";
import { classText } from "../shop/format";

const root = getComputedStyle(document.documentElement);
const token = (name: string) => root.getPropertyValue(name).trim();

/** The contrast of two #rrggbb colours, as WCAG 2 counts it. */
function contrast(one: string, two: string): string {
  const light = (hex: string) => [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  const [high, low] = [light(one), light(two)].sort((a, b) => b - a) as [number, number];
  return `${((high + 0.05) / (low + 0.05)).toFixed(1)} : 1`;
}

const NAMES = ["bone", "red", "leaf", "plum", "yellow", "bottle", "ink", "brown", "blue", "orange"];
const rods = store.sizeClasses.map((c) => ({ id: c.id, name: NAMES[c.id - 1], limit: classText(c.id, "cm"), contrast: contrast(token(`--rod-${c.id}`), token(`--on-${c.id}`)) }));
const colours = ["--ink", "--ink-2", "--soft", "--line", "--line-2", "--ground", "--ground-2", "--good", "--bad"]
  .map((name) => ({ name, value: token(name), contrast: contrast(token(name), token("--ground")) }));
const sizes = [8, 7, 6, 5, 4, 3, 2, 1].map((n) => ({ name: `--t-${n}`, value: token(`--t-${n}`) }));
const spaces = ["--r", "--tap-row", "--tap", "--side", "--max"].map((name) => ({ name, value: token(name) }));
</script>

<template>
  <section class="base" aria-label="Foundations">
    <h2>Foundations</h2>

    <h3>Rods</h3>
    <ul class="rods">
      <li v-for="r in rods" :key="r.id" :class="`rod-${r.id}`">
        <strong>rod-{{ r.id }} {{ r.name }}</strong><span>{{ r.limit }}</span><span class="num">Text {{ r.contrast }}</span>
        <span class="tones"><i class="wash" :title="`--wash-${r.id}`"></i><i class="deep" :title="`--deep-${r.id}`"></i></span>
      </li>
    </ul>

    <h3>Greys and state colours</h3>
    <ul class="colours">
      <li v-for="c in colours" :key="c.name"><i :style="{ background: `var(${c.name})` }"></i><code>{{ c.name }}</code><span class="soft num">{{ c.value }}</span><span class="soft num">{{ c.contrast }} on white</span></li>
    </ul>

    <h3>Type sizes</h3>
    <ul class="type">
      <li v-for="s in sizes" :key="s.name"><code>{{ s.name }}</code><span class="soft num">{{ s.value }}</span><span class="sample" :style="{ fontSize: `var(${s.name})` }">A lamp of 42 cm</span></li>
    </ul>

    <h3>Spacing and radius</h3>
    <ul class="spaces">
      <li v-for="s in spaces" :key="s.name"><code>{{ s.name }}</code><span class="soft num">{{ s.value }}</span><i v-if="s.name !== '--r' && s.name !== '--max'" :style="{ width: `var(${s.name})` }"></i><i v-else-if="s.name === '--r'" class="corner"></i></li>
    </ul>

    <h3>Buttons</h3>
    <div class="row">
      <button type="button" class="btn">Add to cart</button>
      <button type="button" class="btn line">Apply</button>
      <button type="button" class="btn slim">Compare</button>
      <button type="button" class="btn line slim">Order 10 more</button>
      <button type="button" class="btn" disabled>Sold out</button>
      <a class="btn" aria-disabled="true">Not yet</a>
    </div>
    <button type="button" class="btn wide">.btn.wide</button>
    <div class="row on-dark dark"><button type="button" class="btn">On dark</button><button type="button" class="btn line">On dark, line</button></div>

    <h3>Links</h3>
    <div class="row"><a href="#main">A plain link</a><a href="#main" class="link">.link</a><button type="button" class="link">button.link</button></div>

    <h3>Fields</h3>
    <div class="fields">
      <div class="field"><label for="w-text">Full name</label><input id="w-text" class="input" placeholder="Placeholder" /></div>
      <div class="field"><label for="w-select">Country</label><select id="w-select" class="input"><option>Choose a country</option><option>India</option></select></div>
      <div class="field"><label for="w-wrong">Email</label><input id="w-wrong" class="input" value="sam@" aria-invalid="true" /><p class="wrong">Enter a complete email address, for example kim@example.com.</p></div>
      <div class="field"><label for="w-off">Disabled</label><input id="w-off" class="input" value="No change" disabled /><p class="hint">A hint under a field.</p></div>
      <div class="field"><label for="w-area">What do you like, and what not?</label><textarea id="w-area" class="input" rows="3"></textarea></div>
      <div class="row"><label><input type="checkbox" checked /> Checkbox</label><label><input type="radio" checked /> Radio</label><input type="range" aria-label="Range" /></div>
    </div>

    <h3>Table</h3>
    <table>
      <thead><tr><th>Product</th><th>In stock</th></tr></thead>
      <tbody><tr><th>Floor lamp</th><td class="num">12</td></tr><tr><th>Wall clock</th><td class="num">0</td></tr></tbody>
    </table>
  </section>
</template>

<style scoped>
.base { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; }
h2 { font-size: var(--t-5); }
h3 { margin-top: 1.25rem; }
i { display: inline-block; }
code { font-size: var(--t-2); }
.rods { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 0.5rem; }
.rods li { display: grid; padding: 0.625rem 0.75rem; border-radius: var(--r); background: var(--rod); color: var(--on); font-size: var(--t-2); }
.tones { display: flex; gap: 0.25rem; margin-top: 0.375rem; }
.tones i { width: 2rem; height: 0.875rem; outline: 1px solid var(--on); }
.wash { background: var(--wash); }
.deep { background: var(--deep); }
.colours { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 0.75rem; }
.colours li { display: grid; }
.colours i { height: 2rem; outline: 1px solid var(--line-2); border-radius: var(--r); }
.type li, .spaces li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 1rem; padding: 0.25rem 0; border-top: 1px solid var(--line); }
.type .soft, .spaces .soft { min-width: 14rem; font-size: var(--t-2); }
.type code, .spaces code { min-width: 4.5rem; }
.sample { line-height: 1.2; }
.spaces i { align-self: center; height: 0.75rem; background: var(--ink); }
.spaces .corner { width: 2rem; height: 2rem; border: 2px solid var(--ink); background: none; border-radius: var(--r); }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }
.dark { padding: 1rem; background: var(--ink); }
.fields { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr)); gap: 1rem; align-items: start; max-width: 60rem; }
</style>
