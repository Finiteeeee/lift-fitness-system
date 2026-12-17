<template>
  <AppCard class="timer-card">
    <view class="timer-top"
      ><text class="timer-title">组间休息</text
      ><text class="timer-display">{{ displayTime }}</text></view
    >
    <view class="timer-controls">
      <button class="timer-preset" @click="start(60)">60 秒</button>
      <button class="timer-preset" @click="start(90)">90 秒</button>
      <button class="timer-preset" @click="start(120)">120 秒</button>
      <button class="timer-custom" @click="choosing = true">自定义</button>
    </view>
    <view v-if="remaining > 0" class="timer-controls timer-session-controls">
      <button v-if="remaining > 0" class="timer-pause" @click="togglePause">
        {{ running ? '暂停' : '继续' }}
      </button>
      <button
        class="timer-reset"
        :disabled="remaining === 0"
        :aria-disabled="remaining === 0"
        @click="reset"
      >
        清零
      </button>
    </view>
  </AppCard>
  <NumberWheel
    v-if="choosing"
    title="休息时长 · 秒"
    :initial="customSeconds"
    :values="durations"
    confirm-text="开始休息"
    @cancel="choosing = false"
    @confirm="startCustom"
  />
</template>

<script setup lang="ts">
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import AppCard from './ui/AppCard.vue'
import NumberWheel from './ui/NumberWheel.vue'
import { computed, onUnmounted, ref, watch } from 'vue'
import { secondsUntil } from '../utils/rest-timer'

const props = withDefaults(defineProps<{ pageVisible?: boolean }>(), { pageVisible: true })
const remaining = ref(0)
const running = ref(false)
const choosing = ref(false)
const customSeconds = ref(90)
const durations = Array.from({ length: 120 }, (_, index) => (index + 1) * 5)
function startCustom(seconds: number) {
  customSeconds.value = seconds
  choosing.value = false
  start(seconds)
}
let intervalId: ReturnType<typeof setInterval> | undefined
let deadline = 0
let pageVisible = true
let appVisible = true
const displayTime = computed(
  () =>
    `${String(Math.floor(remaining.value / 60)).padStart(2, '0')}:${String(remaining.value % 60).padStart(2, '0')}`
)

function clearIntervalTask() {
  if (intervalId) clearInterval(intervalId)
  intervalId = undefined
}
function stop() {
  clearIntervalTask()
  running.value = false
  deadline = 0
}
function reset() {
  stop()
  remaining.value = 0
}
function togglePause() {
  if (running.value) {
    remaining.value = secondsUntil(deadline)
    stop()
  } else if (remaining.value > 0) {
    deadline = Date.now() + remaining.value * 1000
    running.value = true
    sync()
  }
}
function sync() {
  if (!running.value || !pageVisible || !appVisible) return
  remaining.value = secondsUntil(deadline)
  if (remaining.value === 0) {
    stop() // Clear before notifying: repeated foreground events cannot produce duplicate alerts.
    // #ifndef H5
    try {
      uni.vibrateShort({ type: 'medium', success: () => {}, fail: () => {} })
    } catch {
      /* Keep the visual reminder if this runtime cannot vibrate. */
    }
    // #endif
    uni.showModal({ title: '休息结束', content: '下一组准备开始！', showCancel: false })
  } else if (!intervalId) intervalId = setInterval(sync, 250)
}
function start(seconds: number) {
  stop()
  deadline = Date.now() + seconds * 1000
  remaining.value = seconds
  running.value = true
  sync()
}
function showPage() {
  pageVisible = true
  sync()
}
function hidePage() {
  pageVisible = false
  clearIntervalTask()
}
function showApp() {
  appVisible = true
  sync()
}
function hideApp() {
  appVisible = false
  clearIntervalTask()
}
uni.$on('app:show', showApp)
uni.$on('app:hide', hideApp)
// #ifdef H5
function visibilityChanged() {
  document.hidden ? hideApp() : showApp()
}
document.addEventListener('visibilitychange', visibilityChanged)
// #endif
watch(
  () => props.pageVisible,
  (visible) => (visible ? showPage() : hidePage()),
  { immediate: true }
)

onUnmounted(() => {
  stop()
  uni.$off('app:show', showApp)
  uni.$off('app:hide', hideApp)
  // #ifdef H5
  document.removeEventListener('visibilitychange', visibilityChanged)
  // #endif
})
</script>

<style scoped>
.timer-card {
  padding: 14px;
}
.timer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.timer-title {
  color: var(--color-muted);
  font-size: 14px;
}
.timer-display {
  color: var(--color-accent);
  font-size: 28px;
  line-height: 1.2;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.timer-controls {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 10px;
}
.timer-preset,
.timer-custom,
.timer-pause,
.timer-reset {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  flex: 1;
  min-height: 44px;
  margin: 0;
  padding: 8px;
  border: 1px solid var(--color-edge);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: 14px;
  line-height: 1.5;
}
.timer-preset:active {
  background: var(--color-accent-wash);
  color: var(--color-accent);
}
/* #ifndef H5 */
.timer-controls {
  gap: 0;
}
.timer-preset + .timer-preset,
.timer-custom,
.timer-pause,
.timer-reset {
  margin-left: 10px;
}
/* #endif */
.timer-controls .timer-reset[disabled] {
  background: var(--color-surface);
  color: #777783;
}
</style>
