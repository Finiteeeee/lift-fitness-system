<template>
  <button
    class="app-back-button"
    :class="{ 'app-back-button--inline': inline }"
    role="button"
    :tabindex="disabled ? -1 : 0"
    :disabled="disabled"
    :aria-disabled="disabled"
    @click="activate"
    @keydown="onKeydown"
  >
    <view class="app-back-button__arrow" aria-hidden="true" />
    <text>{{ label }}</text>
  </button>
</template>
<script setup lang="ts">
// Native button semantics, shared surface only: each page owns navigation and unsaved changes.
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
const props = withDefaults(defineProps<{ label: string; disabled?: boolean; inline?: boolean }>(), {
  disabled: false,
  inline: false
})
const emit = defineEmits<{ click: [] }>()
function onKeydown(event: KeyboardEvent) {
  // #ifdef H5
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    activate()
  }
  // #endif
}
function activate() {
  if (!props.disabled) emit('click')
}
</script>
<style scoped>
.app-back-button {
  display: flex;
  width: fit-content;
  max-width: 100%;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  margin: 0 0 20px;
  padding: 10px 16px;
  border: 1px solid var(--color-edge);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
  /* #ifdef H5 */
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  /* #endif */
}
.app-back-button--inline {
  margin-bottom: 0;
}
.app-back-button__arrow {
  width: 8px;
  height: 8px;
  flex: none;
  margin: 0 11px 0 3px;
  border: solid var(--color-muted);
  border-width: 0 0 2px 2px;
  transform: rotate(45deg);
}
.app-back-button[disabled] {
  opacity: 0.5;
}
</style>
