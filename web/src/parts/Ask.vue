<script setup lang="ts">
// A question before a step that cannot be taken back. The safe answer has the focus.
import { ref, useId } from "vue";
defineProps<{ title: string; text: string; yes: string; no?: string }>();
const emit = defineEmits<{ yes: [] }>();
const box = ref<HTMLDialogElement>();
const name = useId();
defineExpose({ open: () => box.value!.showModal() });
</script>

<template>
  <dialog ref="box" class="ask" :aria-labelledby="name" @click="$event.target === box && box!.close()">
    <form method="dialog">
      <h2 :id="name">{{ title }}</h2>
      <p>{{ text }}</p>
      <div class="do"><button class="btn" value="yes" @click="emit('yes')">{{ yes }}</button><button class="btn line" value="no" autofocus>{{ no ?? "No, go back" }}</button></div>
    </form>
  </dialog>
</template>

<style scoped>
.ask { margin: auto; width: min(28rem, calc(100vw - 2 * var(--side))); padding: 0; border: 3px solid var(--ink); border-radius: var(--r); color: var(--ink); }
.ask::backdrop { background: rgb(29 26 34 / 0.55); }
form { display: grid; gap: 0.75rem; padding: 1.5rem; }
h2 { font-size: var(--t-5); }
.do { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 0.75rem; }
</style>
