<script setup lang="ts">
// The product in 3D at its true size, with a measuring rod for width, depth and height.
// The viewer library loads only when this opens, so no page pays for it before.
import { computed, onMounted, reactive, ref, shallowRef, useTemplateRef, type Component } from "vue";
import type { ModelViewerElement } from "@google/model-viewer";
import Photo from "../parts/Photo.vue";
import type { Photo as PhotoFacts, Size } from "../engine/types";
import { classOf } from "../shop/catalogue";
import { length, longest, sizeText } from "../shop/format";

// The page passes Rod.vue in: an import here would split it into its own file, which every product page would load.
const { src, name, size, photo, rod } = defineProps<{ src: string; name: string; size: Size; photo: PhotoFacts; rod: Component }>();

/** Where the camera stops, and where it starts its one short turn. */
const REST = "30deg 75deg 120%";
const FROM = "-20deg 75deg 120%";

const viewer = useTemplateRef<ModelViewerElement>("viewer");
const state = ref<"loading" | "ready" | "error" | "none">("loading");
const library = ref(false);
const progress = ref(0);
/** A failed file stays in the viewer's memory, so a new try asks for it under a new address. */
const attempt = ref(0);
const url = computed(() => (attempt.value ? `${src}?try=${attempt.value}` : src));
const orbit = ref(REST);
const decay = ref(50);

async function start() {
  state.value = "loading";
  progress.value = 0;
  // The library would wait for ever in a browser that does not draw in 3D.
  if (!document.createElement("canvas").getContext("webgl2")) { state.value = "none"; return; }
  try {
    await import("@google/model-viewer");
    library.value = true;
  } catch {
    state.value = "error";
  }
}
onMounted(() => {
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) orbit.value = FROM;
  void start();
});
function retry() {
  attempt.value++;
  void start();
}

const onProgress = (e: Event) => {
  const { totalProgress, reason } = (e as CustomEvent<{ totalProgress: number; reason: string }>).detail;
  if (reason === "model-load") progress.value = totalProgress;
};
const onError = (e: Event) => {
  if ((e as CustomEvent<{ type: string }>).detail.type === "loadfailure") state.value = "error";
};

// The eight corners of the box around the model are hotspots. Bit 1 is right, bit 2 is up, bit 4 is front.
const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7];
function onLoad() {
  // The visitor can leave while the file loads.
  const v = viewer.value;
  if (!v) return;
  const c = v.getBoundingBoxCenter();
  const d = v.getDimensions();
  const at = (i: number, bit: number, centre: number, long: number) => centre + (i & bit ? long : -long) / 2;
  for (const i of CORNERS) v.updateHotspot({ name: `hotspot-${i}`, position: `${at(i, 1, c.x, d.x)}m ${at(i, 2, c.y, d.y)}m ${at(i, 4, c.z, d.z)}m` });
  state.value = "ready";
  requestAnimationFrame(() => {
    draw();
    if (orbit.value === REST) return;
    decay.value = 320;
    orbit.value = REST;
    setTimeout(() => { decay.value = 50; }, 2500);
  });
}

interface Point { x: number; y: number }
type Side = "w" | "d" | "h";
interface Drawn { id: Side; long: number; up: boolean; at: string }
const rods = shallowRef<Drawn[]>([]);
const frame = reactive({ w: 0, h: 0 });
/** No rod on a side that is too short on the screen, or that points almost at the camera. */
const SHORT = 48;
const TOWARD = 0.93;
const GAP = 8;

/** Of the four edges along each side, takes the one that is free of the model on the screen. */
function draw() {
  const v = viewer.value;
  if (!v || state.value !== "ready") return;
  const points = CORNERS.map((i) => v.queryHotspot(`hotspot-${i}`)?.canvasPosition);
  if (points.some((p) => !p)) return;
  const p = points as Point[];
  frame.w = v.clientWidth;
  frame.h = v.clientHeight;
  const edge = (a: number, b: number) => [p[a]!, p[b]!] as const;
  const most = (edges: (readonly [Point, Point])[], score: (a: Point, b: Point) => number) => edges.reduce((best, e) => (score(...e) > score(...best) ? e : best));
  const low = (a: Point, b: Point) => a.y + b.y;
  const { theta, phi } = v.getCameraOrbit();
  const toward = { w: Math.abs(Math.sin(phi) * Math.sin(theta)), d: Math.abs(Math.sin(phi) * Math.cos(theta)), h: 0 };
  const out: Drawn[] = [];
  const add = (id: Side, a: Point, b: Point) => {
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (long < SHORT || toward[id] > TOWARD) return;
    const up = id === "h";
    const turn = (Math.atan2(up ? b.x - a.x : b.y - a.y, up ? a.y - b.y : b.x - a.x) * 180) / Math.PI;
    // Rod draws 14 px to the right of an upright side and below a flat one.
    const away = up ? `translate(${-14 - GAP} 0)` : `translate(0 ${GAP})`;
    out.push({ id, up, long, at: `translate(${a.x} ${a.y}) rotate(${turn}) ${away}` });
  };
  // Width and depth lie on the floor, on the near side: the edge that is lower on the screen. Left end first, so the text is upright.
  for (const [id, edges] of [["w", [edge(0, 1), edge(4, 5)]], ["d", [edge(0, 4), edge(1, 5)]]] as const) {
    const [a, b] = most([...edges], low);
    add(id, a.x <= b.x ? a : b, a.x <= b.x ? b : a);
  }
  // Height stands on the left edge of the outline, from the floor up.
  const [floor, top] = most([edge(0, 2), edge(1, 3), edge(4, 6), edge(5, 7)], (a, b) => -a.x - b.x);
  add("h", floor, top);
  rods.value = out;
}

let watcher: ResizeObserver | undefined;
/** The corners move when the frame changes its size. The viewer needs one frame to follow. */
const watchSize = (el: unknown) => {
  watcher?.disconnect();
  if (!(el instanceof HTMLElement)) return;
  watcher = new ResizeObserver(() => requestAnimationFrame(() => requestAnimationFrame(draw)));
  watcher.observe(el);
};
</script>

<template>
  <div class="model">
    <div :ref="watchSize" class="view">
      <model-viewer
        v-if="library && state !== 'error'" :key="attempt" ref="viewer" :class="state" :src="url" :alt="`${name} in 3D, ${sizeText(size)}. Use the arrow keys to turn it.`"
        camera-controls touch-action="pan-y" disable-pan disable-tap interaction-prompt="none" shadow-intensity="1" shadow-softness="1"
        :camera-orbit="orbit" max-camera-orbit="auto 90deg auto" :interpolation-decay="decay" ar ar-modes="webxr quick-look" ar-scale="fixed"
        @load="onLoad" @error="onError" @progress="onProgress" @camera-change="draw"
      >
        <span v-for="i in CORNERS" :key="i" :slot="`hotspot-${i}`" data-position="0m 0m 0m" aria-hidden="true"></span>
        <span slot="progress-bar"></span>
        <button slot="ar-button" type="button" class="btn slim ar">See it in your room</button>
      </model-viewer>
      <svg v-if="state === 'ready'" class="rods" :viewBox="`0 0 ${frame.w} ${frame.h}`" aria-hidden="true">
        <g v-for="r in rods" :key="r.id" :transform="r.at">
          <component :is="rod" :x="0" :y="0" :up="r.up" :mm="size[r.id]" :px="r.long / size[r.id]" :label="`${r.id.toUpperCase()} ${length(size[r.id])}`" />
        </g>
      </svg>
    </div>
    <div v-if="state === 'loading'" class="cover">
      <Photo :photo="photo" alt="" sizes="(max-width: 64rem) 92vw, 46rem" eager />
      <svg class="load" :class="`rod-${classOf(longest(size))}`" width="100%" height="14" role="progressbar" aria-label="Loading the 3D view" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(progress * 100)">
        <rect class="track" width="100%" height="14" rx="2" />
        <rect class="fill" :width="`${Math.max(4, progress * 100)}%`" height="14" rx="2" />
      </svg>
    </div>
    <div v-else-if="state === 'error'" class="cover" role="alert">
      <p>The 3D view did not load.</p>
      <button type="button" class="btn slim" @click="retry">Try again</button>
    </div>
    <div v-else-if="state === 'none'" class="cover" role="alert"><p>This browser cannot show 3D. The photos show the same product.</p></div>
  </div>
</template>

<style scoped>
.model { position: relative; height: 100%; }
/* The free edge around the viewer holds the rods and their text. */
.view { position: absolute; inset: 4.25rem 2.75rem 4rem 3rem; }
model-viewer { width: 100%; height: 100%; --poster-color: transparent; }
model-viewer.loading { opacity: 0; }
.rods { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ar { position: absolute; right: 0; top: 0; }
.cover { position: absolute; inset: 4.25rem 3.75rem 2rem; display: grid; grid-template-rows: minmax(0, 1fr) auto; justify-items: center; align-items: center; gap: 1rem; }
.cover[role="alert"] { grid-template-rows: auto auto; align-content: center; font-weight: 650; }
.cover img { width: 100%; height: 100%; object-fit: contain; }
.load { max-width: 20rem; }
.track { fill: #fff; }
.fill { fill: var(--rod); }
.rod-1 .fill { stroke: var(--deep); }
</style>
