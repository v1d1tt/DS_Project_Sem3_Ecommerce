<script setup lang="ts">
// A cover drawn as typography: no images, so no third-party art to license.
// Colour comes from the culture, the band pattern from the kind of work.
import { computed } from "vue";
import type { Book } from "../engine/protocol";
import { cultureCode, cultureHue } from "./catalog";

const props = defineProps<{ book: Book; size?: "s" | "m" | "l" }>();

const hue = computed(() => cultureHue(props.book.culture));
const paper = computed(() => `oklch(90% 0.035 ${hue.value})`);
const band = computed(() => `oklch(36% 0.07 ${hue.value})`);
const ink = computed(() => `oklch(22% 0.03 ${hue.value})`);

/** Break the title into lines of about 13 characters, at most five. */
const lines = computed(() => {
  const out: string[] = [];
  let line = "";
  for (const word of props.book.title.replace(/^The /, "").split(" ")) {
    if (line && (line + " " + word).length > 13) {
      out.push(line);
      line = word;
    } else line = line ? line + " " + word : word;
  }
  if (line) out.push(line);
  if (out.length <= 5) return out;
  // A long title is cut after five lines and says so; the page shows it in full.
  return [...out.slice(0, 4), `${out[4]!}…`];
});
// Fit the longest line into the 88-unit text width (serif glyphs average about 0.56 em).
const titleSize = computed(() => {
  const longest = Math.max(...lines.value.map((l) => l.length));
  const byLines = lines.value.length > 3 ? 12 : lines.value.length > 2 ? 13.5 : 15;
  return Math.min(byLines, 88 / (longest * 0.56));
});
const author = computed(() => {
  const a = props.book.author;
  return a.length > 22 ? a.slice(0, 21) + "…" : a;
});
const callNo = computed(() => `${cultureCode(props.book.culture)} ${props.book.edition_year}`);
const motif = computed(() => {
  const k = props.book.kind;
  if (k === "epic") return "rules";
  if (k === "saga") return "zigzag";
  if (k === "history" || k === "chronicle") return "grid";
  if (k === "myth collection" || k === "folklore") return "rings";
  if (k === "scripture" || k === "philosophy") return "diamond";
  if (k === "travel") return "wave";
  return "ticks";
});
</script>

<template>
  <svg class="cover" :class="size ?? 'm'" viewBox="0 0 120 180" role="img" :aria-label="`Cover of ${book.title}`">
    <rect width="120" height="180" :fill="paper" />
    <rect x="0" y="0" width="7" height="180" :fill="band" opacity="0.9" />
    <g :stroke="band" :fill="band" stroke-width="1.6">
      <template v-if="motif === 'rules'">
        <rect x="16" y="16" width="92" height="3" stroke="none" />
        <rect x="16" y="22" width="92" height="1" stroke="none" />
      </template>
      <polyline v-else-if="motif === 'zigzag'" fill="none" points="16,24 24,16 32,24 40,16 48,24 56,16 64,24 72,16 80,24 88,16 96,24 104,16" />
      <g v-else-if="motif === 'grid'" fill="none" stroke-width="0.8">
        <path d="M16 14h92M16 19h92M16 24h92M28 12v14M52 12v14M76 12v14M100 12v14" />
      </g>
      <g v-else-if="motif === 'rings'" fill="none">
        <circle cx="62" cy="20" r="7" /><circle cx="62" cy="20" r="3" /><circle cx="40" cy="20" r="3" /><circle cx="84" cy="20" r="3" />
      </g>
      <path v-else-if="motif === 'diamond'" fill="none" d="M62 10l10 10-10 10-10-10zM62 15l5 5-5 5-5-5z" />
      <path v-else-if="motif === 'wave'" fill="none" d="M16 20q8-8 16 0t16 0 16 0 16 0 16 0 16 0" />
      <path v-else fill="none" stroke-width="1" d="M16 22h92M20 16v6M36 18v4M52 16v6M68 18v4M84 16v6M100 18v4" />
    </g>
    <text :fill="ink" class="t" :font-size="titleSize" x="16" y="52">
      <tspan v-for="(l, i) in lines" :key="i" x="16" :dy="i === 0 ? 0 : titleSize * 1.12">{{ l }}</tspan>
    </text>
    <line x1="16" x2="104" y1="146" y2="146" :stroke="band" stroke-width="0.6" />
    <text :fill="ink" class="a" x="16" y="158">{{ author }}</text>
    <text :fill="band" class="c" x="16" y="170">{{ callNo }}</text>
  </svg>
</template>

<style scoped>
.cover { display: block; width: 100%; height: auto; border-radius: 2px 4px 4px 2px; box-shadow: var(--shadow); }
.t { font-family: var(--serif); font-weight: 640; letter-spacing: -0.01em; }
.a { font-family: var(--serif); font-size: 8.5px; font-style: italic; }
.c { font-family: var(--mono); font-size: 7px; letter-spacing: 0.04em; }
</style>
