<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { closeLabEngine, labEngine } from "../engine/client";
import type { RaceKind, RaceResult, RaceSize } from "../engine/protocol";
import { record } from "../xray/xray";

interface Row {
  kind: RaceKind;
  name: string;
  what: string;
  /** Short name of the naive version, for the X-ray. */
  naive: string;
  /** What the naive version does, for the idle line. */
  against: string;
}

const ROWS: Row[] = [
  { kind: "trie_prefix", name: "Trie", what: "Finds books by the start of a word in the title", naive: "scan", against: "a scan of every word" },
  { kind: "price_range", name: "Price tree", what: "Lists the books in a price range, in price order", naive: "filter and sort", against: "filtering every price, then sorting" },
  { kind: "lru", name: "LRU cache", what: "Remembers the books looked at last", naive: "deque", against: "a list searched one entry at a time" },
  { kind: "undo", name: "Undo history", what: "Takes back the last cart change", naive: "replay", against: "replaying every change from the start" },
  { kind: "order_queue", name: "Order queue", what: "Hands out the order that is due first", naive: "sorted list", against: "a sorted list that shifts on every insert" },
  { kind: "bought_together", name: "Co-purchase graph", what: "Finds books bought together with one book", naive: "basket count", against: "counting over every basket" },
  { kind: "top_k", name: "Top ten", what: "Picks the ten best sellers", naive: "full sort", against: "sorting everything" },
];

const SIZES: { n: RaceSize; label: string }[] = [
  { n: 1000, label: "1,000" },
  { n: 10000, label: "10,000" },
  { n: 100000, label: "100,000" },
];

type Cell = { phase: "running" } | { phase: "done"; result: RaceResult } | { phase: "failed"; error: string };

const route = useRoute();
const router = useRouter();
// The size is kept in the URL (?size=10000). Anything that is not one of the three sizes falls back to 1,000.
const asked = Number(route.query.size);
const size = ref<RaceSize>(SIZES.find((s) => s.n === asked)?.n ?? 1000);
watch(size, (n) => void router.replace({ query: n === 1000 ? {} : { size: String(n) } }));
// One cell per structure and size, so changing the size does not lose results.
const cells = reactive(new Map<string, Cell>());
const runningAll = ref(false);
// The races run in a worker of their own. Leaving the page stops it, and any race still running with it.
let left = false;
onBeforeUnmount(() => {
  left = true;
  closeLabEngine();
});

const key = (kind: RaceKind, n: number) => `${kind}:${n}`;
const cellOf = (kind: RaceKind) => cells.get(key(kind, size.value));
const fmt = new Intl.NumberFormat("en-US");

async function run(row: Row, n: RaceSize = size.value) {
  if (left) return; // "Run all" was still going when the visitor left: do not start a new worker
  const k = key(row.kind, n);
  if (cells.get(k)?.phase === "running") return;
  cells.set(k, { phase: "running" });
  try {
    const { value, ms } = await labEngine().call("race", row.kind, n);
    cells.set(k, { phase: "done", result: value });
    record({
      title: `Raced the ${row.name.toLowerCase()} against ${row.against} on ${fmt.format(n)} made-up items`,
      trace: { structure: row.name.toLowerCase(), operation: "race", steps: [] },
      stepCount: value.ours.steps,
      ms,
      naiveSteps: value.naive.steps,
      naiveLabel: row.naive,
      diagram: { kind: "none" },
    });
  } catch (err) {
    cells.set(k, { phase: "failed", error: err instanceof Error ? err.message : String(err) });
  }
}

async function runAll() {
  runningAll.value = true;
  const n = size.value;
  try {
    // One after the other: the Lab worker runs one race at a time, and each result shows as soon as it is done.
    for (const row of ROWS) await run(row, n);
  } finally {
    runningAll.value = false;
  }
}

const doneCount = computed(() => ROWS.filter((r) => cellOf(r.kind)?.phase === "done").length);

function steps(n: number) {
  return fmt.format(n);
}
function time(ms: number) {
  if (ms < 0.1) return "<0.1 ms";
  if (ms < 10) return `${ms.toFixed(1)} ms`;
  return `${fmt.format(Math.round(ms))} ms`;
}
/** How many times fewer steps ours took. It is a ratio of steps, not of time: the times sit in the columns before it. */
function fewer(r: RaceResult) {
  const x = r.naive.steps / Math.max(r.ours.steps, 1);
  return `${x >= 10 ? fmt.format(Math.round(x)) : x.toFixed(1)}×`;
}

// Bar chart, hand drawn: one bar per side, length is log10 of the steps.
const W = 560;
const LEFT = 52;
const RIGHT = 90;
function chart(r: RaceResult) {
  const maxExp = Math.max(1, Math.ceil(Math.log10(Math.max(r.ours.steps, r.naive.steps, 10))));
  const plot = W - LEFT - RIGHT;
  const end = (s: number) => LEFT + Math.max(2, (Math.log10(Math.max(s, 1)) / maxExp) * plot);
  const ticks = Array.from({ length: maxExp + 1 }, (_, i) => ({
    x: LEFT + (i / maxExp) * plot,
    text: i === 0 ? "1" : i < 3 ? String(10 ** i) : i < 6 ? `${10 ** (i - 3)}k` : `${10 ** (i - 6)}M`,
  }));
  return { oursEnd: end(r.ours.steps), naiveEnd: end(r.naive.steps), ticks, mid: LEFT + plot / 2 };
}
</script>

<template>
  <section class="lab" aria-labelledby="lab-title">
    <div class="intro">
      <h1 id="lab-title">The Lab</h1>
      <p>
        These are the same structures the shop uses, racing naive versions on made-up data of the size you pick.
        Both sides answer the same questions, and the page checks that the answers match.
      </p>
    </div>

    <div class="controls">
      <fieldset class="field">
        <legend>Data size</legend>
        <div class="seg">
          <label v-for="s in SIZES" :key="s.n" :class="{ on: size === s.n }">
            <input v-model="size" type="radio" name="size" :value="s.n" />
            <span class="num">{{ s.label }}</span>
          </label>
        </div>
      </fieldset>
      <button type="button" class="btn primary" :disabled="runningAll" @click="runAll">
        <span v-if="runningAll" class="spinner" aria-hidden="true" />
        {{ runningAll ? "Running all…" : "Run all" }}
      </button>
      <p class="count num" aria-live="polite">{{ doneCount }} of {{ ROWS.length }} done at {{ fmt.format(size) }}</p>
    </div>

    <div class="scroller" tabindex="0" role="region" aria-label="Race results">
      <table>
        <caption class="visually-hidden">Each structure against its naive version at {{ fmt.format(size) }} items</caption>
        <thead>
          <tr>
            <th scope="col">Structure</th>
            <th scope="col">What it does</th>
            <th scope="col" class="r">Ours</th>
            <th scope="col" class="r">Naive</th>
            <th scope="col" class="r">Fewer steps</th>
            <th scope="col">Answers</th>
            <th scope="col"><span class="visually-hidden">Run</span></th>
          </tr>
        </thead>
        <tbody v-for="row in ROWS" :key="row.kind" :data-testid="`row-${row.kind}`">
          <tr class="main">
            <th scope="row" class="name">{{ row.name }}</th>
            <td class="what">{{ row.what }}</td>
            <template v-if="cellOf(row.kind)?.phase === 'done'">
              <template v-for="r in [(cellOf(row.kind) as { result: RaceResult }).result]" :key="r.kind">
                <td class="r num nowrap"><span class="big">{{ steps(r.ours.steps) }}</span> steps<br /><span class="dim">{{ time(r.ours.ms) }}</span></td>
                <td class="r num nowrap"><span class="big">{{ steps(r.naive.steps) }}</span> steps<br /><span class="dim">{{ time(r.naive.ms) }}</span></td>
                <td class="r num speed" data-testid="fewer-steps">{{ fewer(r) }}</td>
                <td class="same" :class="r.same_answer ? 'ok' : 'bad'">{{ r.same_answer ? "same answer" : "different!" }}</td>
              </template>
            </template>
            <template v-else-if="cellOf(row.kind)?.phase === 'running'">
              <td class="r running" colspan="4" aria-busy="true">running…</td>
            </template>
            <template v-else>
              <td class="r dim" colspan="4">{{ cellOf(row.kind)?.phase === "failed" ? "no result" : "not run yet" }}</td>
            </template>
            <td class="act">
              <button type="button" class="btn small" :disabled="cellOf(row.kind)?.phase === 'running'" :aria-label="`Run ${row.name}`" @click="run(row)">
                <span v-if="cellOf(row.kind)?.phase === 'running'" class="spinner" aria-hidden="true" />
                <template v-else>Run</template>
              </button>
            </td>
          </tr>
          <tr class="detail">
            <td colspan="7">
              <template v-if="cellOf(row.kind)?.phase === 'done'">
                <template v-for="r in [(cellOf(row.kind) as { result: RaceResult }).result]" :key="r.kind">
                  <svg class="chart" :viewBox="`0 0 ${W} 96`" role="img" :aria-label="`${row.name}: ${steps(r.ours.steps)} steps against ${steps(r.naive.steps)} for ${row.naive}, log scale`">
                    <text x="0" y="20" class="lbl">ours</text>
                    <text x="0" y="42" class="lbl">naive</text>
                    <rect :x="LEFT" y="8" :width="chart(r).oursEnd - LEFT" height="16" class="bar ours" />
                    <rect :x="LEFT" y="30" :width="chart(r).naiveEnd - LEFT" height="16" class="bar naive" />
                    <text :x="chart(r).oursEnd + 6" y="20" class="val">{{ steps(r.ours.steps) }}</text>
                    <text :x="chart(r).naiveEnd + 6" y="42" class="val">{{ steps(r.naive.steps) }}</text>
                    <line :x1="LEFT" y1="56" :x2="W - RIGHT" y2="56" class="axis" />
                    <g v-for="t in chart(r).ticks" :key="t.x">
                      <line :x1="t.x" y1="56" :x2="t.x" y2="60" class="axis" />
                      <text :x="t.x" y="72" text-anchor="middle" class="tick">{{ t.text }}</text>
                    </g>
                    <text :x="chart(r).mid" y="90" text-anchor="middle" class="tick">steps (log scale)</text>
                  </svg>
                  <p class="why">{{ r.explanation }} A batch of {{ fmt.format(r.ops) }} operations on {{ fmt.format(r.n) }} made-up items.</p>
                </template>
              </template>
              <p v-else-if="cellOf(row.kind)?.phase === 'running'" class="why">Racing the {{ row.name.toLowerCase() }} against {{ row.against }}…</p>
              <div v-else-if="cellOf(row.kind)?.phase === 'failed'" class="failed" role="alert">
                <p>This race failed: {{ (cellOf(row.kind) as { error: string }).error }}</p>
                <button type="button" class="btn small" @click="run(row)">Try again</button>
              </div>
              <p v-else class="why">Run races the {{ row.name.toLowerCase() }} against {{ row.against }} on {{ fmt.format(size) }} made-up items, then shows the steps and the time for both.</p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="note">
      The data is synthetic: titles and prices come from a seeded generator, so the same size gives the same data every time.
      Building each structure is not timed. Steps count comparisons and moves on both sides; times come from your browser and change a little from run to run.
    </p>
  </section>
</template>

<style scoped>
.lab { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; min-width: 0; }
.intro h1 { font-family: var(--serif); font-size: clamp(30px, 4.4vw, 46px); font-weight: 600; letter-spacing: -0.015em; }
.intro p { color: var(--ink-2); max-width: 62ch; margin: 10px 0 0; font-size: 17px; }

.controls { display: flex; flex-wrap: wrap; align-items: end; gap: 16px 24px; }
.field { border: 0; margin: 0; padding: 0; min-width: 0; }
.field legend { font-size: 13px; color: var(--ink-2); padding: 0; margin-bottom: 6px; }
.seg { display: inline-flex; border: 1.5px solid var(--ink); border-radius: var(--r-2); overflow: hidden; }
.seg label { position: relative; padding: 8px 14px; cursor: pointer; background: var(--card); }
.seg label + label { border-left: 1px solid var(--ink); }
.seg label.on { background: var(--ink); color: var(--paper); }
.seg input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
.seg label:has(input:focus-visible) { outline: 2px solid var(--signal); outline-offset: 2px; }
.count { margin: 0 0 8px; color: var(--ink-2); font-size: 14px; }

.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border: 1.5px solid var(--ink); background: var(--card); color: var(--ink); padding: 8px 14px; border-radius: var(--r-2); cursor: pointer; }
.btn.primary { background: var(--ink); color: var(--paper); }
.btn.small { padding: 4px 12px; min-width: 56px; }
.btn:active:not(:disabled) { transform: scale(0.97); }
.btn:disabled { cursor: progress; opacity: 0.75; }
.spinner { width: 14px; height: 14px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: spin 700ms linear infinite; }

.scroller { position: relative; overflow-x: auto; max-width: 100%; border: 1px solid var(--rule); border-radius: var(--r-2); background: var(--card); }
table { border-collapse: collapse; width: 100%; min-width: 760px; }
th, td { text-align: left; padding: 10px 8px; vertical-align: top; }
thead th { font-size: 13px; font-weight: 600; color: var(--ink-2); border-bottom: 1px solid var(--ink); white-space: nowrap; }
.r { text-align: right; }
.nowrap { white-space: nowrap; }
tbody { border-top: 1px solid var(--rule); }
tbody:first-of-type { border-top: 0; }
.name { font-weight: 600; white-space: nowrap; }
.what { color: var(--ink-2); max-width: 20ch; }
.big { font-weight: 600; }
.dim { color: var(--ink-3); font-size: 13px; }
.speed { font-weight: 600; font-size: 18px; }
.same { white-space: nowrap; font-size: 14px; }
.same.ok { color: var(--ok); }
.same.bad { color: var(--danger); font-weight: 600; }
.running { color: var(--ink-2); }
.act { text-align: right; }
.detail td { padding-top: 0; padding-bottom: 14px; }
.chart { display: block; width: 100%; max-width: 560px; height: auto; }
.chart .lbl, .chart .val, .chart .tick { font-family: var(--mono); font-size: 11px; fill: var(--ink-2); }
.chart .val { fill: var(--ink); font-variant-numeric: tabular-nums; }
.chart .bar.ours { fill: var(--signal); }
.chart .bar.naive { fill: var(--ink-3); }
.chart .axis { stroke: var(--ink-3); stroke-width: 1; }
.why { margin: 6px 0 0; font-size: 14px; color: var(--ink-2); max-width: 70ch; }
.failed { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; color: var(--danger); }
.failed p { margin: 0; }
.note { margin: 0; color: var(--ink-2); font-size: 14px; max-width: 70ch; }

@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 640px) {
  .btn, .seg label { min-height: 44px; }
  .seg label { display: inline-flex; align-items: center; }
}
@media (prefers-reduced-motion: reduce) {
  .spinner { animation: none; border-right-color: currentColor; border-style: dotted; }
}
</style>
