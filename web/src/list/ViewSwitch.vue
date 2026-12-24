<script setup lang="ts">
// Photos or all things at one scale. The same two buttons above every list.
import Icon from "../parts/Icon.vue";

defineProps<{ scaled: boolean }>();
const emit = defineEmits<{ pick: [scaled: boolean] }>();
</script>

<template>
  <div class="views" role="group" aria-label="View">
    <button type="button" :aria-pressed="!scaled" @click="emit('pick', false)">Photos</button>
    <button type="button" :aria-pressed="scaled" @click="emit('pick', true)"><Icon name="ruler" :size="20" />To scale</button>
  </div>
</template>

<style scoped>
.views { display: inline-flex; border: 2px solid var(--ink); border-radius: var(--r); }
.views button { display: inline-flex; align-items: center; gap: 0.5rem; min-height: var(--tap); padding: 0 0.875rem; font-weight: 650; }
.views [aria-pressed="false"]:hover { background: var(--ground-2); }
.views [aria-pressed="true"] { background: var(--ink); color: #fff; }
@media (max-width: 48rem) {
  .views button { flex: 1 1 auto; justify-content: center; padding: 0 0.625rem; white-space: nowrap; }
  .views .icon { display: none; }
}
</style>
