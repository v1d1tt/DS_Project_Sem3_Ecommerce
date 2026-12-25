<script setup lang="ts">
// The first thing in the shop: products from a ring to a sofa on one floor, all at one scale.
// The rods under them pick a size; the camera goes there.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useRouter } from "vue-router";
import { lineup, productCount, productPath, sizeCounts, store, type LineupItem } from "../shop/catalogue";
import { classText, length, money, plural } from "../shop/format";
import { units } from "../shop/prefs";
import { apart, close, far, fly, labelWidth, near, open, place, touches, type Camera, type Frame, type Label, type Rect } from "./stage";

const router = useRouter();
// The ready-made HTML shows this frame; the browser scales it until the script has measured the real one.
// It loads two photos: the one in the frame, and the one that comes in first when the camera opens.
const still: Frame = { w: 1440, h: 560, left: 52, right: 1388 };
const frame = shallowRef<Frame>(still);
const camera = shallowRef<Camera>(near(lineup, still));
const live = ref(false);
const moving = ref(false);
const picked = ref<number | null>(null);
const pointed = ref<LineupItem | null>(null);
const focused = ref<LineupItem | null>(null);
const large = ref(new Set<number>());
const behind = ref(new Set<number>());
/** Where the words and the buttons are on the stage. */
const blocks = shallowRef<Rect[]>([]);

const box = ref<HTMLElement>();
const words = ref<HTMLElement>();
const svg = ref<SVGSVGElement>();

/** Dark rods need white text and white buttons. */
const DARK = new Set([2, 4, 6, 7, 8, 9]);
const ground = computed(() => picked.value ?? 10);
const rods = computed(() => store.sizeClasses.map((c, i) => {
  const limit = c.mm ?? store.sizeClasses[i - 1]!.mm!;
  const n = units.value === "cm" ? limit / 10 : Math.round(limit / 25.4);
  return { id: c.id, name: c.mm ? classText(c.id) : `${n}+ ${units.value}`, label: c.mm ? String(n) : `${n}+`, count: sizeCounts[i]! };
}));
const shopTo = computed(() => (picked.value ? { path: "/search", query: { size: picked.value } } : "/search"));
const shopText = computed(() => (picked.value ? `Shop ${plural(sizeCounts[picked.value - 1]!, "product")}, ${classText(picked.value).toLowerCase()}` : `Browse all ${productCount} products`));

const photoOf = (i: LineupItem) => `${i.photo.src}${large.value.has(i.item) ? "" : "-s"}.avif`;
const textOf = (i: LineupItem) => `${i.name}, ${length(i.side)}, ${money(i.price)}`;

/** Lines with the real measure, like in a drawing. In the wide view only three products have one, on a phone one. */
interface Mark extends Label { id: number; line: string; text: string }
const marks = computed<Mark[]>(() => {
  if (moving.value) return [];
  const f = frame.value;
  const own = picked.value ? lineup.filter((i) => i.rod === picked.value) : [];
  const last = lineup[lineup.length - 1]!;
  const wide = !live.value ? [lineup[0]!] : f.w < 700 ? [last] : [lineup[0]!, last, ...lineup.filter((i) => i.rod === 8)];
  const list = new Set(own.length ? own : wide);
  if (pointed.value) list.add(pointed.value);
  const all = [...list].filter((i) => !behind.value.has(i.item)).map((i): Mark => {
    const r = place(i, camera.value, f);
    if (r.right - r.left < 20) {
      // Too small for a line along it: the text goes above its neighbours, with a line down to it.
      const beside = lineup.map((o) => place(o, camera.value, f)).filter((o) => o.left < r.left + 120 && o.right > r.left);
      const y = Math.min(...beside.map((o) => o.top)) - 14;
      const x = (r.left + r.right) / 2;
      return { id: i.item, line: `M${x} ${y - 4}V${r.top - 5}`, y, text: length(i.side), name: i.name, at: r.left, anchor: "start" };
    }
    const y = i.upright ? Math.max(38, r.top - 2) : Math.max(46, r.top - 16);
    // The line follows the side that it measures.
    const line = i.upright ? `M${r.left - 15} ${r.top}h10M${r.left - 15} ${r.bottom - 1}h10M${r.left - 10} ${r.top}V${r.bottom}` : `M${r.left} ${y - 5}v10M${r.right} ${y - 5}v10M${r.left} ${y}H${r.right}`;
    // A long name over a narrow product goes to the left, away from the taller things on its right.
    const left = r.right - labelWidth(i.name);
    if (i.upright && r.right - r.left + 40 < labelWidth(i.name) && left > 8) return { id: i.item, line, y, text: length(i.side), name: i.name, at: r.right, anchor: "end" };
    const at = Math.min(f.w - 8, Math.max(8, (r.left + r.right) / 2));
    const anchor = at < 90 ? "start" : at > f.w - 90 ? "end" : "middle";
    return { id: i.item, line, y, text: length(i.side), name: i.name, at: anchor === "start" ? r.left : anchor === "end" ? r.right : at, anchor };
  });
  // The product under the pointer comes first. A label that would run into it, or into the words, goes away.
  const top = all.find((m) => m.id === pointed.value?.item);
  if (!top) return apart(all, blocks.value);
  const { x, y, width, height } = ring(pointed.value!);
  return apart([top, ...all.filter((m) => m !== top)], [...blocks.value, { left: x - 14, right: x + width, top: y, bottom: y + height }], top);
});

/** The frame around the product that has the keyboard focus. */
function ring(i: LineupItem) {
  const r = place(i, camera.value, frame.value);
  return { x: r.left - 5, y: r.top - 5, width: r.right - r.left + 10, height: r.bottom - r.top + 3 };
}

function measure() {
  const stage = svg.value!.getBoundingClientRect();
  const inner = box.value!.querySelector(".wrap")!;
  const pad = parseFloat(getComputedStyle(inner).paddingLeft);
  const edge = inner.getBoundingClientRect();
  frame.value = { w: stage.width, h: stage.height, left: edge.left - stage.left + pad, right: edge.right - stage.left - pad };
  blocks.value = [...words.value!.children].map((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left - stage.left - 16, right: r.right - stage.left + 16, top: r.top - stage.top - 8, bottom: r.bottom - stage.top + 8 };
  });
}
/** A product that would stand behind the words is not shown. */
function look(c: Camera) {
  camera.value = c;
  const next = new Set(lineup.filter((i) => { const r = place(i, c, frame.value); return blocks.value.some((b) => touches(r, b)); }).map((i) => i.item));
  if (next.size !== behind.value.size || [...next].some((n) => !behind.value.has(n))) behind.value = next;
}
/** Large files only for products that are large on the screen. */
async function sharpen(c: Camera) {
  for (const i of lineup) {
    const r = place(i, c, frame.value);
    if (large.value.has(i.item) || Math.max(r.right - r.left, r.bottom - r.top) * devicePixelRatio < 520 || r.right < 0 || r.left > frame.value.w) continue;
    const picture = new Image();
    picture.src = `${i.photo.src}.avif`;
    await picture.decode().then(() => { large.value = new Set([...large.value, i.item]); }).catch(() => undefined);
  }
}

let request = 0;
let calm = false;
function go(to: Camera, path: typeof fly, ms: number, wait = 0) {
  cancelAnimationFrame(request);
  if (calm || document.hidden) { moving.value = false; look(to); void sharpen(to); return; }
  const from = camera.value;
  const start = performance.now() + wait;
  void sharpen(to);
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    if (t > 0) moving.value = true;
    look(t === 1 ? to : path(from, to, t));
    if (t < 1) request = requestAnimationFrame(step);
    else moving.value = false;
  };
  request = requestAnimationFrame(step);
}
const target = () => (picked.value ? close(lineup, picked.value, frame.value) : far(lineup, frame.value));
async function pick(rod: number) {
  picked.value = picked.value === rod ? null : rod;
  pointed.value = null;
  // The buttons have other words now, so they take another place.
  await nextTick();
  measure();
  go(target(), fly, 850);
}

let watcher: ResizeObserver | undefined;
onMounted(() => {
  calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  measure();
  // Start from what the visitor sees now: the same drawing, scaled by the browser.
  const m = svg.value!.getScreenCTM()!;
  const at = svg.value!.getBoundingClientRect();
  camera.value = { s: camera.value.s * m.a, x: camera.value.x * m.a + (m.e - at.left) };
  live.value = true;
  void sharpen(camera.value);
  go(target(), open, 2600, 650);
  let first = true;
  watcher = new ResizeObserver(() => {
    // The first report has the size from above, unless the window changed in between. Then the drawing has to follow.
    const { width, height } = svg.value!.getBoundingClientRect();
    const same = first && width === frame.value.w && height === frame.value.h;
    first = false;
    if (same) return;
    cancelAnimationFrame(request);
    moving.value = false;
    measure();
    look(target());
  });
  watcher.observe(box.value!);
});
onBeforeUnmount(() => { cancelAnimationFrame(request); watcher?.disconnect(); });
</script>

<template>
  <section ref="box" class="lineup" :class="[`rod-${ground}`, { 'on-dark': DARK.has(ground) }]" aria-labelledby="hello">
    <svg
      ref="svg" class="stage" :viewBox="live ? `0 0 ${frame.w} ${frame.h}` : `0 0 ${still.w} ${still.h}`" preserveAspectRatio="xMaxYMax slice"
      role="group" aria-label="Products side by side at one scale"
    >
      <g :transform="`translate(${camera.x.toFixed(2)} ${frame.h}) scale(${camera.s.toFixed(4)})`">
        <a
          v-for="(i, n) in lineup" :key="i.item" class="thing" :class="{ behind: behind.has(i.item) }" :href="productPath(i)" :aria-label="textOf(i)" :tabindex="behind.has(i.item) ? -1 : 0"
          @click.exact.prevent="router.push(productPath(i))" @pointerenter="pointed = i" @pointerleave="pointed = null" @focus="pointed = focused = i" @blur="pointed = focused = null"
        >
          <svg v-if="i.crop" :x="i.x" :y="-i.high" :width="i.wide" :height="i.high" :viewBox="`${i.x} ${-i.high} ${i.wide} ${i.high}`"><image :href="live || n < 2 ? photoOf(i) : undefined" :x="i.image.x" :y="i.image.y" :width="i.image.w" :height="i.image.h" /></svg>
          <image v-else :href="live || n < 2 ? photoOf(i) : undefined" :x="i.image.x" :y="i.image.y" :width="i.image.w" :height="i.image.h" />
        </a>
      </g>
      <g class="marks" aria-hidden="true">
        <rect v-if="focused && !moving" v-bind="ring(focused)" rx="3" />
        <g v-for="m in marks" :key="m.id">
          <path :d="m.line" />
          <text :x="m.at" :y="m.y - 28" :text-anchor="m.anchor">{{ m.name }}</text>
          <text class="cm" :x="m.at" :y="m.y - 10" :text-anchor="m.anchor">{{ m.text }}</text>
        </g>
      </g>
    </svg>

    <div class="wrap over">
      <div ref="words" class="words">
        <h1 id="hello">Everything here is drawn to scale.</h1>
        <p>{{ productCount }} products for home, work and play. Each one shows its true width, depth and height, so you know it fits before you buy it.</p>
        <div class="do">
          <RouterLink class="btn" :to="shopTo">{{ shopText }}</RouterLink>
          <button v-if="picked" type="button" class="btn line" @click="pick(picked)">Show all sizes</button>
          <RouterLink v-else class="btn line" to="/fit">Check my space</RouterLink>
        </div>
      </div>
    </div>

    <div class="rods" role="group" aria-label="Pick a size">
      <p class="what">Longest side, in {{ units === "cm" ? "cm" : "inches" }}</p>
      <button v-for="r in rods" :key="r.id" type="button" :class="[`rod-${r.id}`, `len-${r.id}`]" :aria-pressed="picked === r.id" :aria-label="`${r.name}, ${plural(r.count, 'product')}`" @click="pick(r.id)">
        <span class="num">{{ r.label }}<span v-if="r.id > 3" class="unit">&nbsp;{{ units }}</span></span> <span v-if="r.id > 5" class="count num">{{ plural(r.count, "product") }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.lineup { position: relative; display: grid; grid-template-rows: 1fr auto; height: clamp(30rem, calc(100dvh - 9.5rem), 50rem); overflow: hidden; background: var(--rod); color: var(--on); transition: background-color 500ms, color 300ms; }
.stage { position: absolute; left: 0; right: 0; top: 0; width: 100%; height: calc(100% - 4.25rem); overflow: hidden; }
.thing { transition: opacity 180ms; outline: 0; cursor: pointer; }
.thing.behind { opacity: 0; pointer-events: none; }
.marks { pointer-events: none; animation: show 300ms var(--out); }
.marks path { stroke: var(--on); stroke-width: 2; fill: none; }
.marks rect { stroke: var(--on); stroke-width: 3; fill: none; }
.marks text { fill: var(--on); font-size: 0.875rem; font-weight: 600; }
.marks .cm { font-size: 1.0625rem; font-weight: 800; font-variant-numeric: tabular-nums; }
@keyframes show { from { opacity: 0; } }

.over { position: relative; padding-top: clamp(1.5rem, 5vh, 3.75rem); pointer-events: none; }
.words { display: grid; justify-items: start; gap: 1.125rem; }
.words > * { pointer-events: auto; }
h1 { max-width: 11.5ch; font-size: clamp(2.5rem, min(1.2rem + 4.8vw, 11vh), 5.5rem); font-weight: 800; line-height: 0.96; letter-spacing: -0.03em; }
p { max-width: 27rem; font-size: var(--t-4); line-height: 1.45; }
.do { display: flex; flex-wrap: wrap; gap: 0.75rem; }

.rods { position: relative; grid-row: 2; display: flex; height: 4.25rem; }
.rods button { flex: var(--len) 1 0; min-width: 0; display: grid; align-content: center; padding: 0 0.5rem 0.125rem; background: var(--rod); color: var(--on); font-weight: 750; line-height: 1.2; overflow: hidden; white-space: nowrap; box-shadow: inset 0 0 0 0 var(--on); transition: box-shadow var(--move) var(--out), background var(--quick); }
.rods .len-1, .rods .len-2, .rods .len-3 { padding-inline: 0; text-align: center; }
.rods button:hover { background: var(--deep); color: var(--on); }
.rods .rod-5:hover, .rods .rod-10:hover, .rods .rod-1:hover, .rods .rod-3:hover { color: var(--ink); }
.rods [aria-pressed="true"] { box-shadow: inset 0 0.5rem 0 0 var(--on); }
.rods button:focus-visible { outline-offset: -5px; outline-color: var(--on); box-shadow: inset 0 0 0 2px var(--rod); z-index: 1; }
.count { font-size: var(--t-2); font-weight: 500; }
.what { display: none; }

/* A low window: the words take less height, so that the small products have room under them. */
@media (max-height: 50rem) and (min-width: 43.76rem) {
  .over { padding-top: clamp(1rem, 3.5vh, 1.75rem); }
  .words { gap: 0.875rem; }
  h1 { max-width: 17ch; font-size: clamp(2.5rem, 1.2rem + 3.2vw, 3.75rem); }
  p { max-width: 30rem; font-size: var(--t-3); }
}

@media (max-width: 43.75rem) {
  .lineup { height: auto; grid-template-rows: auto 17rem auto; }
  .stage { position: relative; grid-row: 2; height: 100%; }
  .over { grid-row: 1; padding-top: 1.75rem; }
  .words { gap: 0.875rem; }
  h1 { font-size: clamp(2.5rem, 12.5vw, 3.5rem); }
  p { font-size: var(--t-3); }
  /* On a small screen the rods stand up: five stairs on a base of the five large sizes. Ten in a row are too narrow for a finger. */
  .rods { grid-row: 3; display: grid; grid-template-columns: repeat(5, 1fr); align-items: end; height: auto; padding-top: 0.75rem; }
  .rods button { height: calc(2.25rem + var(--len) * 0.525rem); padding: 0.5rem 0 0; align-content: start; text-align: center; }
  .rods button:nth-of-type(n + 6) { height: 3.5rem; padding: 0; align-content: center; }
  .rods .count, .rods .unit { display: none; }
  /* The low stairs on the left leave room for it. */
  .what { display: block; position: absolute; left: var(--side); top: 0.375rem; font-size: var(--t-1); font-weight: 650; }
  .rods [aria-pressed="true"] { box-shadow: inset 0 0.3rem 0 0 var(--on); }
}
</style>
