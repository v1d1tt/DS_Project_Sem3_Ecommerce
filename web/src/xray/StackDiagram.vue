<script setup lang="ts">
defineProps<{ done: string[]; undone: string[]; moved_to: "done" | "undone" | null; dropped: number }>();
</script>

<template>
  <figure class="stacks">
    <div class="pair">
      <section v-for="name in (['done', 'undone'] as const)" :key="name" :aria-label="`${name} stack, top first`">
        <h3 class="mono">{{ name }}</h3>
        <ol v-if="(name === 'done' ? done : undone).length">
          <li v-for="(label, i) in name === 'done' ? done : undone" :key="i" :class="{ top: i === 0, moved: i === 0 && moved_to === name }">{{ label }}</li>
        </ol>
        <p v-else class="none mono">empty</p>
      </section>
    </div>
    <p v-if="dropped" class="note mono">{{ dropped }} undone {{ dropped === 1 ? "step was" : "steps were" }} dropped: a new change cannot be redone after an undo.</p>
    <figcaption>
      Every cart change is pushed on "done". Undo pops it and pushes it on "undone";
      redo moves it back. Both are one step, however long the cart history is.
    </figcaption>
  </figure>
</template>

<style scoped>
.stacks { margin: 0; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
h3 { font-size: 11px; font-weight: 600; color: var(--ink-3); margin-bottom: 4px; }
ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; max-height: 190px; overflow: auto; }
li { border: 1.5px solid var(--rule); border-radius: var(--r-1); padding: 3px 6px; font-size: 12px; line-height: 1.25; background: var(--card); overflow-wrap: anywhere; }
li.top { border-color: var(--ink); }
li.moved { border-color: var(--signal); background: var(--signal-soft); animation: ink 220ms both; }
.none { margin: 0; font-size: 11px; color: var(--ink-3); border: 1.5px dashed var(--rule); border-radius: var(--r-1); padding: 3px 6px; }
.note { margin: 8px 0 0; font-size: 11px; color: var(--danger); }
figcaption { margin-top: 12px; font-size: 13px; color: var(--ink-2); }
@keyframes ink { from { opacity: 0; transform: translateY(-4px); } }
</style>
