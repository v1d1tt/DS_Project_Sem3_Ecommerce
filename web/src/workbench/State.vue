<script setup lang="ts">
// One state of a component, and the line that says what the component did.
import { camelize, computed, provide, ref, shallowReactive, toHandlerKey, useTemplateRef } from "vue";
import { routeLocationKey, useRouter } from "vue-router";
import { show, touch } from "./log";
import type { State, Stated } from "./states";

const { part, label, state } = defineProps<{ part: Stated; label: string; state: State }>();
const { $slot, $ground, $width, $height, $svg, $route, $act, $on, $closed, ...given } = state;
const props = shallowReactive<Record<string, unknown>>(given);
if ($route) provide(routeLocationKey, useRouter().resolve($route) as never);

const line = ref("");
const write = (text: string) => { line.value = text; };
const emits = (part.component as { emits?: string[] }).emits ?? [];
const handlers = Object.fromEntries(emits.map((name) => [toHandlerKey(camelize(name)), async (...args: unknown[]) => {
  write(`${name}: ${args.map(show).join(", ")}`);
  if (name.startsWith("update:")) props[name.slice(7)] = args[0];
  Object.assign(props, await $on?.[name]?.({ ...props } as never, ...(args as never[])));
}]));

const slot = computed(() => (typeof $slot === "string" ? () => $slot : $slot));
const open = ref(!$closed);
const it = useTemplateRef("it");
const style = { width: $width && `${$width}px` };
const height = $height && `${$height}px`;
</script>

<template>
  <figure class="bench-state" :style="style">
    <figcaption>
      <span>{{ label }}</span>
      <button v-for="(run, name) in $act" :key="name" type="button" class="link" @click="touch(write); run(it as never)">{{ name }}</button>
    </figcaption>
    <!-- A form of its own, so that radio buttons of one state do not clear those of the next. -->
    <form class="bench-stage" :class="$ground" :style="{ height }" @submit.self.prevent @click.capture="touch(write)" @keydown.capture="touch(write)">
      <button v-if="!open" type="button" class="btn line slim" @click="open = true">Show this state. It writes an error to the console.</button>
      <svg v-else-if="$svg" :width="$svg[0]" :height="$svg[1]"><component :is="part.component" v-bind="{ ...props, ...handlers }" /></svg>
      <component :is="part.component" v-else ref="it" v-bind="{ ...props, ...handlers }">
        <template v-if="slot" #default><component :is="slot" /></template>
      </component>
    </form>
    <p class="bench-log num" aria-live="polite">{{ line }}</p>
  </figure>
</template>

<style scoped>
.bench-state { width: 100%; max-width: 100%; min-width: 0; }
figcaption { display: flex; flex-wrap: wrap; gap: 0 1rem; margin-bottom: 0.25rem; font-size: var(--t-2); font-weight: 650; }
/* Long class names, because the root of a component in a stage takes these styles too.
   contain keeps what is fixed to the window inside the stage. */
.bench-stage { position: relative; contain: layout; padding: 1rem; outline: 1px solid var(--line); background: var(--rod, var(--ground)); color: var(--on, var(--ink)); }
.bench-stage:focus-within { z-index: 2; }
/* For parts that reach the edges of the page, or a little over their own edge. */
.bench-bleed { padding: 0; }
.bench-side { padding-inline: var(--side); }
/* For a drawing that fills its place in the store. */
.bench-fill > :deep(svg) { width: 100%; height: 100%; }
/* One page shows many states, and a view transition allows a name only once. */
.bench-stage :deep(.shot) { view-transition-name: none; }
.bench-log { min-height: 1.5rem; font-size: var(--t-1); color: var(--soft); overflow-wrap: anywhere; }
</style>
