<template>
  <view v-if="visible" class="select-layer" @touchmove.stop>
    <view class="select-mask" @touchmove.stop.prevent @click="$emit('close')" />
    <view class="select-sheet" role="dialog" aria-modal="true" :aria-label="title">
      <view class="select-heading"
        ><text class="select-title">{{ title }}</text
        ><button class="sheet-close secondary-button" tabindex="0" @click="$emit('close')">
          取消
        </button></view
      >
      <scroll-view scroll-y class="select-options" :style="{ height: options.length * 60 + 'px' }">
        <button
          v-for="option in options"
          :key="option.value"
          class="sheet-option"
          :class="{ 'is-selected': option.value === value }"
          :aria-pressed="option.value === value"
          tabindex="0"
          @click="$emit('select', option.value)"
        >
          <text>{{ option.label }}</text
          ><view v-if="option.value === value" class="selection-check" aria-hidden="true" />
        </button>
      </scroll-view>
    </view>
  </view>
</template>
<script setup lang="ts">
import { inject, watch, nextTick, onUnmounted } from 'vue'
import { MEMBER_TABS, type MemberTabsContext } from '../../navigation/member-tabs'
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
const props = defineProps<{
  visible: boolean
  title: string
  value: string
  options: { value: string; label: string }[]
}>()
const emit = defineEmits<{ close: []; select: [value: string] }>()
const host = inject<MemberTabsContext | null>(MEMBER_TABS, null)
let registered = false
watch(
  () => props.visible,
  (visible) => {
    if (!host || visible === registered) return
    host.overlays.value += visible ? 1 : -1
    registered = visible
  },
  { immediate: true }
)
onUnmounted(() => {
  if (host && registered) host.overlays.value--
})
// #ifdef H5
let priorFocus: HTMLElement | null = null,
  priorBodyOverflow = ''
watch(
  () => props.visible,
  async (open) => {
    if (open) {
      priorFocus = document.activeElement as HTMLElement
      priorBodyOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      await nextTick()
      document.querySelector<HTMLElement>('.sheet-option.is-selected, .sheet-option')?.focus()
    } else {
      document.body.style.overflow = priorBodyOverflow
      priorFocus?.focus()
    }
  }
)
function keydown(event: KeyboardEvent) {
  if (!props.visible) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
  if (event.key === 'Tab') {
    const items = [...document.querySelectorAll<HTMLElement>('.select-sheet [tabindex="0"]')]
    const first = items[0],
      last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }
}
document.addEventListener('keydown', keydown)
onUnmounted(() => {
  document.removeEventListener('keydown', keydown)
  if (props.visible) document.body.style.overflow = priorBodyOverflow
})
// #endif
</script>
<style scoped>
.select-layer {
  position: fixed;
  z-index: 100;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
}
.select-mask {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background: rgba(0, 0, 0, 0.6);
}
.select-sheet {
  position: absolute;
  bottom: 0;
  left: 50%;
  width: 100%;
  max-width: 480px;
  transform: translateX(-50%);
  padding: 20px 20px calc(24px + var(--safe-area-bottom, env(safe-area-inset-bottom, 0px)));
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 28px 28px 0 0;
  background: #202127;
  box-shadow: 0 -12px 40px rgba(0, 0, 0, 0.25);
}
/* #ifdef H5 */
.select-sheet {
  background: rgba(32, 33, 39, 0.94);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
}
/* #endif */
.select-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.select-title {
  color: var(--color-text);
  font-size: 20px;
  font-weight: 700;
}
.sheet-close {
  min-width: 64px;
  color: var(--color-muted);
}
.select-options {
  max-height: 55vh;
}
.sheet-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 52px;
  margin: 8px 0 0;
  padding: 12px 16px;
  border: 1px solid var(--color-edge);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--color-text);
  font-size: 16px;
  line-height: 1.5;
  text-align: left;
}
.sheet-option.is-selected {
  color: var(--color-accent);
  border-color: var(--color-accent-edge);
  background: var(--color-accent-wash);
}
.selection-check {
  width: 8px;
  height: 14px;
  margin: -4px 5px 0 12px;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
</style>
