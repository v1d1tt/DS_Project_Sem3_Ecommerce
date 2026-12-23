<script setup lang="ts">
// Width, depth and height of a free space, typed in the visitor's units and kept in mm.
import type { Space } from "../engine/types";
import { units } from "../shop/prefs";

defineProps<{ dark?: boolean }>();
const space = defineModel<Space>({ required: true });
const SIDES = [{ id: "w", name: "Width" }, { id: "d", name: "Depth" }, { id: "h", name: "Height" }] as const;
const shown = (mm: number | null) => (mm === null ? "" : String(Math.round((units.value === "cm" ? mm / 10 : mm / 25.4) * 2) / 2));
function typed(id: "w" | "d" | "h", event: Event) {
  const n = parseFloat((event.target as HTMLInputElement).value.replace(",", "."));
  space.value = { ...space.value, [id]: n > 0 ? Math.min(99_999, Math.round(n * (units.value === "cm" ? 10 : 25.4))) : null };
}
</script>

<template>
  <fieldset class="space" :class="{ dark }">
    <legend class="hide">Your free space in {{ units === "cm" ? "centimetres" : "inches" }}</legend>
    <label v-for="s in SIDES" :key="s.id" class="field">
      <span class="label">{{ s.name }}</span>
      <span class="with"><input class="input num" type="text" inputmode="decimal" :value="shown(space[s.id])" placeholder="any" autocomplete="off" @change="typed(s.id, $event)" /><span class="unit">{{ units }}</span></span>
    </label>
  </fieldset>
</template>

<style scoped>
.space { display: grid; grid-template-columns: repeat(3, minmax(0, 7.5rem)); gap: 0.75rem; }
.field { min-width: 0; }
.with { position: relative; display: block; }
.input { padding-right: 2.5rem; font-weight: 700; font-size: var(--t-4); color: var(--ink); }
.unit { position: absolute; right: 0.75rem; top: 50%; transform: translateY(-50%); color: var(--soft); font-size: var(--t-2); pointer-events: none; }
.dark .input { border-color: transparent; }
</style>
