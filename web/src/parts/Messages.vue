<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import Icon from "./Icon.vue";
import { dismiss, hold, messages, type Message } from "../shop/say";

/** The lower edge of the header. While it is in view, a wide window shows the messages under the cart. */
const edge = ref<HTMLElement>();
const under = ref(true);
let watcher: IntersectionObserver | undefined;
onMounted(() => {
  watcher = new IntersectionObserver(([e]) => { under.value = e!.isIntersecting; });
  watcher.observe(edge.value!);
});
onBeforeUnmount(() => watcher?.disconnect());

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
  <div ref="edge" class="edge">
    <div ref="box" class="messages no-print" :class="{ under }" role="status" aria-live="polite" @mouseenter="hold(true)" @mouseleave="hold(false)" @focusin="enter" @focusout="hold(false)">
      <TransitionGroup name="msg">
        <p v-for="m in messages" :key="m.id" class="msg" :class="[m.tone, { added: m.added }]">
          <span>{{ m.text }}</span>
          <RouterLink v-if="m.added && $route.name !== 'cart'" to="/cart" class="go" @click="dismiss(m.id)">Go to cart</RouterLink>
          <button v-if="m.action" type="button" class="do" @click="close(m, m.action.run)">{{ m.action.name }}</button>
          <button type="button" class="x" aria-label="Close message" @click="close(m)"><Icon name="close" :size="16" /></button>
        </p>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
.edge { position: relative; }
.messages { position: fixed; z-index: 40; bottom: calc(max(1rem, env(safe-area-inset-bottom)) + var(--foot, 0rem)); left: 50%; translate: -50% 0; display: grid; gap: 0.5rem; width: min(34rem, calc(100vw - 2rem)); }
.msg { display: flex; align-items: center; gap: 0.75rem; min-height: 3.5rem; padding: 0.5rem 0.5rem 0.5rem 1rem; border-radius: var(--r); background: var(--ink); color: #fff; outline: 2px solid #fff; box-shadow: 0 10px 28px -10px rgb(29 26 34 / 0.5); font-weight: 600; line-height: 1.35; }
.msg span { flex: 1; }
.bad { background: var(--bad); }
.go { display: inline-flex; align-items: center; min-height: var(--tap); padding: 0 0.875rem; border-radius: var(--r); background: var(--rod-5); color: var(--ink); font-weight: 750; text-decoration: none; }
.go:hover { background: #fff; }
.do { min-height: var(--tap); padding: 0 0.5rem; font-weight: 700; text-decoration: underline; text-underline-offset: 0.2em; }
.do:hover { text-decoration-thickness: 2px; }
.x { width: var(--tap); height: var(--tap); display: grid; place-items: center; }
.x:hover { background: rgb(255 255 255 / 0.15); border-radius: var(--r); }
.msg-enter-active, .msg-leave-active { transition: opacity var(--move), transform var(--move) var(--out); }
.msg-enter-from, .msg-leave-to { opacity: 0; transform: translateY(1rem); }
.msg-leave-active { position: absolute; width: 100%; bottom: 0; }
/* On a phone the two ways on stand under the text. */
@media (max-width: 52rem) {
  .added { flex-wrap: wrap; padding-top: 0.75rem; }
  .added span { flex-basis: 100%; padding-right: 0.5rem; }
  .added .x { margin-left: auto; }
}
@media (min-width: 52.01rem) {
  .under { position: absolute; top: calc(0.5rem + var(--bar, 0rem)); bottom: auto; left: auto; right: max(var(--side), calc((100% - var(--max)) / 2)); translate: none; }
  .under .msg-enter-from, .under .msg-leave-to { transform: translateY(-1rem); }
  .under .msg-leave-active { top: 0; bottom: auto; }
}
</style>
