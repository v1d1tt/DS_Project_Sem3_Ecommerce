<script setup lang="ts">
import { nextTick, ref } from "vue";
import Icon from "./Icon.vue";
import { dismiss, hold, messages, type Message } from "../shop/say";

const box = ref<HTMLElement>();
/** The part that had the focus before a message got it. The keyboard goes back there. */
let before: HTMLElement | null = null;
function enter(event: FocusEvent) {
  hold(true);
  const from = event.relatedTarget as HTMLElement | null;
  if (from && !box.value!.contains(from)) before = from;
}
function close(message: Message, run?: () => void) {
  const inside = box.value!.contains(document.activeElement);
  run?.();
  dismiss(message.id);
  if (inside) void nextTick(() => (before?.isConnected ? before : document.getElementById("main"))?.focus({ preventScroll: true }));
}
</script>

<template>
  <div ref="box" class="messages no-print" role="status" aria-live="polite" @mouseenter="hold(true)" @mouseleave="hold(false)" @focusin="enter" @focusout="hold(false)">
    <TransitionGroup name="msg">
      <p v-for="m in messages" :key="m.id" class="msg" :class="m.tone">
        <span>{{ m.text }}</span>
        <button v-if="m.action" type="button" class="do" @click="close(m, m.action.run)">{{ m.action.name }}</button>
        <button type="button" class="x" aria-label="Close message" @click="close(m)"><Icon name="close" :size="16" /></button>
      </p>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.messages { position: fixed; z-index: 40; bottom: calc(max(1rem, env(safe-area-inset-bottom)) + var(--foot, 0rem)); left: 50%; translate: -50% 0; display: grid; gap: 0.5rem; width: min(34rem, calc(100vw - 2rem)); }
.msg { display: flex; align-items: center; gap: 0.75rem; min-height: 3.5rem; padding: 0.5rem 0.5rem 0.5rem 1rem; border-radius: var(--r); background: var(--ink); color: #fff; outline: 2px solid #fff; box-shadow: 0 10px 28px -10px rgb(29 26 34 / 0.5); font-weight: 600; line-height: 1.35; }
.msg span { flex: 1; }
.bad { background: var(--bad); }
.do { min-height: var(--tap); padding: 0 0.875rem; border-radius: var(--r); background: var(--rod-5); color: var(--ink); font-weight: 750; }
.do:hover { background: #fff; }
.x { width: var(--tap); height: var(--tap); display: grid; place-items: center; }
.x:hover { background: rgb(255 255 255 / 0.15); border-radius: var(--r); }
.msg-enter-active, .msg-leave-active { transition: opacity var(--move), transform var(--move) var(--out); }
.msg-enter-from, .msg-leave-to { opacity: 0; transform: translateY(1rem); }
.msg-leave-active { position: absolute; width: 100%; bottom: 0; }
</style>
