<template>
  <view
    class="demo-stage"
    :style="{ height: height + 'px', '--reveal-duration': REVEAL_DURATION + 'ms' }"
  >
    <view class="base-scene"><TransitionDemoScene :kind="active" :top="contentTop" /></view>
    <view
      v-if="incoming"
      class="reveal-window"
      :style="windowStyle"
      aria-hidden="true"
      @transitionend="finishReveal"
    >
      <view class="incoming-scene" :style="sceneStyle"
        ><TransitionDemoScene :kind="incoming" :top="contentTop"
      /></view>
    </view>
    <view class="demo-heading" :style="{ top: headerTop + 'px' }">
      <text>转场预览 · 示例内容</text>
      <button
        role="switch"
        :aria-checked="motionOff"
        aria-label="减少动态效果"
        @click="toggleMotion"
      >
        {{ motionOff ? '动效已关闭' : '减少动态效果' }}
      </button>
    </view>
    <view class="demo-note">点击底部导航，体验两个页面之间的切换。</view>
    <view class="demo-tabs" role="navigation" aria-label="原型导航">
      <button
        v-for="tab in demoTabs"
        :key="tab.key"
        class="demo-tab"
        role="button"
        tabindex="0"
        :aria-label="tab.label"
        :aria-current="selected === tab.key ? 'page' : undefined"
        :class="{ 'is-selected': selected === tab.key }"
        @click="choose(tab.key, $event)"
        @keydown.enter.prevent="choose(tab.key, {}, true)"
        @keydown.space.prevent="choose(tab.key, {}, true)"
      >
        <AppIcon
          :name="tab.key"
          :color="selected === tab.key ? '#ccff00' : '#a1a1aa'"
          :size="24"
        /><text>{{ tab.label }}</text>
      </button>
    </view>
    <text class="demo-announcement" role="status" aria-live="polite">{{
      incoming ? '正在切换' : active === 'home' ? '当前为训练示例' : '当前为计划示例'
    }}</text>
  </view>
</template>
<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue'
import { onHide, onReady, onResize } from '@dcloudio/uni-app'
import AppIcon from '../../components/ui/AppIcon.vue'
import TransitionDemoScene from '../../components/TransitionDemoScene.vue'
import { revealCircle, REVEAL_DURATION } from '../../navigation/reveal-circle'

type DemoTab = 'home' | 'plan'
type Tap = { detail?: { x?: number; y?: number }; clientX?: number; clientY?: number }
const info = uni.getWindowInfo()
const width = ref(Math.min(480, info.windowWidth))
const height = ref(info.windowHeight)
let headerTop = 28
// #ifndef H5
headerTop = (info.statusBarHeight || 0) + 48
// #endif
const contentTop = headerTop + 64
const active = ref<DemoTab>('home')
const incoming = ref<DemoTab | null>(null)
const expanded = ref(false)
const motionOff = ref(false)
const systemMotionOff = ref(false)
const origin = ref(revealCircle(width.value, height.value))
const demoTabs: { key: DemoTab; label: string }[] = [
  { key: 'home', label: '训练' },
  { key: 'plan', label: '计划' }
]
let queued: { tab: DemoTab; point: { x: number; y: number } } | null = null
let stageLeft = (info.windowWidth - width.value) / 2
let stageTop = 0
let completionTimer: ReturnType<typeof setTimeout> | undefined
let generation = 0
let disposed = false
const selected = computed(() => incoming.value || active.value)
// This isolated viewport uses a growing rounded overflow window. The content's
// 50% offsets counter its changing size, so text remains stationary and unscaled.
const windowStyle = computed(() => ({
  left: origin.value.x + 'px',
  top: origin.value.y + 'px',
  width: (expanded.value ? origin.value.radius * 2 : 36) + 'px',
  height: (expanded.value ? origin.value.radius * 2 : 36) + 'px'
}))
const sceneStyle = computed(() => ({
  left: `calc(50% - ${origin.value.x}px)`,
  top: `calc(50% - ${origin.value.y}px)`,
  width: width.value + 'px',
  height: height.value + 'px'
}))
function settle(tab: DemoTab) {
  generation++
  clearTimeout(completionTimer)
  active.value = tab
  incoming.value = null
  expanded.value = false
  queued = null
}
async function reveal(tab: DemoTab, point: { x: number; y: number }) {
  if (tab === active.value || disposed) return
  const current = ++generation
  origin.value = revealCircle(width.value, height.value, point)
  incoming.value = tab
  expanded.value = false
  await nextTick()
  // Wait for the initial circle to reach the view layer before changing its size.
  uni
    .createSelectorQuery()
    .select('.reveal-window')
    .boundingClientRect(() => {
      if (disposed || generation !== current || !incoming.value) return
      expanded.value = true
      completionTimer = setTimeout(finishReveal, REVEAL_DURATION + 120)
    })
    .exec()
}
function finishReveal() {
  if (!incoming.value || !expanded.value) return
  const next = queued
  const destination = incoming.value
  settle(destination)
  if (next && next.tab !== destination) {
    const current = generation
    void nextTick(() => {
      if (!disposed && generation === current) void reveal(next.tab, next.point)
    })
  }
}
function choose(tab: DemoTab, event: Tap, keyboard = false) {
  const point = {
    x: (event.detail?.x ?? event.clientX ?? width.value / 2 + stageLeft) - stageLeft,
    y: (event.detail?.y ?? event.clientY ?? height.value - 54) - stageTop
  }
  if (keyboard || motionOff.value || systemMotionOff.value) {
    settle(tab)
    return
  }
  if (incoming.value) {
    queued = { tab, point }
    return
  }
  if (tab === active.value) {
    generation++
    return
  }
  void reveal(tab, point)
}
function toggleMotion() {
  motionOff.value = !motionOff.value
  if (incoming.value) settle(queued?.tab || incoming.value)
}
function measure() {
  uni
    .createSelectorQuery()
    .select('.demo-stage')
    .boundingClientRect((rect) => {
      if (!rect || Array.isArray(rect) || disposed) return
      stageLeft = rect.left
      stageTop = rect.top
      width.value = rect.width
      height.value = rect.height
    })
    .exec()
}
onReady(measure)
onResize((event) => {
  if (incoming.value) settle(queued?.tab || incoming.value)
  height.value = event.size.windowHeight
  width.value = Math.min(480, event.size.windowWidth)
  void nextTick(measure)
})
onHide(() => {
  if (incoming.value) settle(queued?.tab || incoming.value)
})
// #ifdef H5
const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
function updatePreference() {
  systemMotionOff.value = preference.matches
  if (preference.matches && incoming.value) settle(queued?.tab || incoming.value)
}
updatePreference()
preference.addEventListener('change', updatePreference)
// #endif
onUnmounted(() => {
  disposed = true
  generation++
  clearTimeout(completionTimer)
  // #ifdef H5
  preference.removeEventListener('change', updatePreference)
  // #endif
})
</script>
<style scoped>
.demo-stage {
  position: relative;
  width: 100%;
  max-width: 480px;
  margin: 0 auto;
  overflow: hidden;
  background: var(--color-ground);
  color: var(--color-text);
}
.base-scene {
  position: absolute;
  inset: 0;
}
.reveal-window {
  position: absolute;
  z-index: 2;
  border-radius: 50%;
  overflow: hidden;
  transform: translate(-50%, -50%);
  pointer-events: none;
  transition:
    width var(--reveal-duration) cubic-bezier(0.77, 0, 0.175, 1),
    height var(--reveal-duration) cubic-bezier(0.77, 0, 0.175, 1);
}
.incoming-scene {
  position: absolute;
}
.demo-heading {
  position: absolute;
  z-index: 3;
  left: 20px;
  right: 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--color-muted);
  font-size: 12px;
}
.demo-heading button {
  margin: 0;
  padding: 8px 10px;
  min-height: 44px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--color-edge);
  border-radius: 12px;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.3;
}
.demo-note {
  position: absolute;
  z-index: 3;
  bottom: calc(116px + env(safe-area-inset-bottom));
  left: 20px;
  right: 20px;
  text-align: center;
  font-size: 12px;
  color: var(--color-muted);
}
.demo-tabs {
  position: absolute;
  z-index: 4;
  bottom: max(24px, env(safe-area-inset-bottom));
  left: 20px;
  right: 20px;
  display: flex;
  padding: 6px;
  border: 1px solid var(--color-edge);
  border-radius: 999px;
  background: #202027;
  box-shadow: var(--shadow-navigation);
}
.demo-tab {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 58px;
  padding: 8px;
  margin: 0;
  background: transparent;
  color: var(--color-muted);
  border-radius: 999px;
  font-size: 12px;
  line-height: 1.3;
}
.demo-tab text {
  margin-top: 4px;
}
.demo-tab.is-selected {
  background: var(--color-accent-wash);
  color: var(--color-accent);
}
.demo-announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  .reveal-window {
    transition: none;
  }
}
</style>
