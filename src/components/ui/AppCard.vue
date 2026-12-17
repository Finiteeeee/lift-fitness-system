<template>
  <view
    class="app-card"
    :class="{ 'app-card--interactive': interactive }"
    :role="interactive ? 'button' : undefined"
    :tabindex="interactive ? 0 : undefined"
    @click="$emit('click', $event)"
    @keydown.enter="activate"
    @keydown.space="activate"
    ><slot
  /></view>
</template>
<script setup lang="ts">
// WeChat components share page primitives and forward root layout classes without a host box.
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
const props = defineProps<{ interactive?: boolean }>()
const emit = defineEmits(['click'])
function activate(event: KeyboardEvent) {
  if (props.interactive) {
    event.preventDefault()
    emit('click', event)
  }
}
</script>
<style scoped>
.app-card {
  border: 1px solid var(--color-edge);
  border-radius: var(--radius-card);
  background: var(--color-surface);
  box-shadow: var(--shadow-card);
  /* #ifdef H5 */
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
  /* #endif */
  /* #ifndef H5 */
  background: #19191f;
  /* #endif */
}
.app-card--interactive {
  transition:
    transform var(--motion-fast),
    background-color var(--motion-fast),
    border-color var(--motion-fast);
}
.app-card--interactive:active {
  transform: scale(0.985);
  background: var(--color-surface-hover);
  border-color: var(--color-accent-edge);
}
.app-card--interactive:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
}
@media (prefers-reduced-motion: reduce) {
  .app-card--interactive {
    transition: none;
  }
}
</style>
