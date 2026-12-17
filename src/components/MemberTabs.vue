<template>
  <view
    class="member-tabs"
    :class="{ 'member-tabs--switching': incoming }"
    :style="{
      height: height + 'px',
      '--reveal-duration': REVEAL_DURATION + 'ms',
      '--safe-area-bottom': safeBottom + 'px'
    }"
  >
    <template v-for="tab in tabs" :key="tab.key">
      <view
        v-if="active === tab.key || incoming === tab.key"
        class="member-tab-window"
        :id="'member-window-' + tab.key"
        :class="{
          'is-current': active === tab.key,
          'is-revealing': incoming === tab.key,
          'has-overlay': overlays > 0 && requested === tab.key
        }"
        :style="maskStyle(tab.key)"
        :aria-hidden="requested !== tab.key"
        @transitionend="onWindowTransitionEnd(tab.key, $event)"
      >
        <view class="member-tab-viewport" :style="contentStyle(tab.key)">
          <scroll-view
            class="member-tab-scroll"
            scroll-y
            :scroll-top="scrollPositions[tab.key] || 0"
            :show-scrollbar="false"
            @scroll="rememberScroll(tab.key, $event)"
          >
            <HomeTab v-if="tab.key === 'home'" :key="'home-' + ownerVersion" />
            <PlanTab v-if="tab.key === 'plan'" :key="'plan-' + ownerVersion" />
            <ActionTab v-if="tab.key === 'action'" :key="'action-' + ownerVersion" />
            <MineTab v-if="tab.key === 'mine'" :key="'mine-' + ownerVersion" />
          </scroll-view>
        </view>
      </view>
    </template>
    <!-- Fixed actions live beside navigation, outside transformed reveal/scroll layers. -->
    <HomeTrainingDock
      id="home-training-dock"
      v-if="active === 'home' && !incoming"
      :key="'dock-' + ownerVersion"
    />
    <AppTabBar id="member-navigation" :active="requested" />
  </view>
</template>
<script setup lang="ts">
import {
  computed,
  getCurrentInstance,
  nextTick,
  onMounted,
  onUnmounted,
  provide,
  ref,
  watch
} from 'vue'
import HomeTab from '../features/member/HomeTab.vue'
import HomeTrainingDock from '../features/member/HomeTrainingDock.vue'
import PlanTab from '../features/member/PlanTab.vue'
import ActionTab from '../features/member/ActionTab.vue'
import MineTab from '../features/member/MineTab.vue'
import AppTabBar from './ui/AppTabBar.vue'
import { tabs } from '../navigation/tabs'
import {
  MEMBER_TABS,
  validMemberTab,
  type MemberTab,
  type MemberTabsContext
} from '../navigation/member-tabs'
import { revealCircle, REVEAL_DURATION } from '../navigation/reveal-circle'
import { useUserStore } from '../store/user'
const props = defineProps<{
  initial: MemberTab
  entryPath: string
  visible: boolean
  epoch: number
  viewport: { windowWidth: number; windowHeight: number; safeAreaInsets?: { bottom?: number } }
}>()
const instance = getCurrentInstance()
const active = ref<MemberTab>(props.initial)
const incoming = ref<MemberTab | null>(null)
const requested = computed(() => incoming.value || active.value)
const expanded = ref(false)
const width = computed(() => Math.min(480, props.viewport.windowWidth))
const height = computed(() => props.viewport.windowHeight)
const safeBottom = computed(() => props.viewport.safeAreaInsets?.bottom || 0)
const origin = ref(revealCircle(width.value, height.value))
const scrollPositions: Partial<Record<MemberTab, number>> = {}
const cache = new Map<string, unknown>()
const backHandlers = new Map<MemberTab, () => boolean>()
const ownerVersion = ref(0)
const overlays = ref(0)
const user = useUserStore()
let queued: { tab: MemberTab; point: { x: number; y: number } } | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0,
  disposed = false
const systemMotionOff = ref(false)
function syncAddress() {
  // #ifdef H5
  const original = tabs.find((tab) => tab.path === props.entryPath)?.key
  const query = active.value === original ? '' : '?tab=' + active.value
  window.history.replaceState(
    window.history.state,
    '',
    window.location.pathname + window.location.search + '#' + props.entryPath + query
  )
  // #endif
}
function settle(tab: MemberTab) {
  generation++
  clearTimeout(timer)
  active.value = tab
  incoming.value = null
  expanded.value = false
  queued = null
  syncAddress()
}
async function reveal(tab: MemberTab, point: { x: number; y: number }) {
  if (tab === active.value || disposed) return
  const current = ++generation
  origin.value = revealCircle(width.value, height.value, point)
  incoming.value = tab
  expanded.value = false
  await nextTick()
  uni
    .createSelectorQuery()
    .in(instance!.proxy)
    .select('.member-tab-window.is-revealing')
    .boundingClientRect(() => {
      if (disposed || generation !== current || !incoming.value) return
      expanded.value = true
      timer = setTimeout(finishReveal, REVEAL_DURATION + 120)
    })
    .exec()
}
function finishReveal() {
  if (!incoming.value || !expanded.value) return
  const destination = incoming.value,
    next = queued
  settle(destination)
  if (next && next.tab !== destination) {
    const current = generation
    void nextTick(() => {
      if (!disposed && generation === current) void reveal(next.tab, next.point)
    })
  }
}
function onWindowTransitionEnd(tab: string, event: { target?: { id?: string } }) {
  if (incoming.value === tab && event.target?.id === 'member-window-' + tab) finishReveal()
}
function choose(tab: MemberTab, event: any = {}, keyboard = false) {
  if (!validMemberTab(tab)) return
  const point = {
    x:
      (event.detail?.x ?? event.clientX ?? props.viewport.windowWidth / 2) -
      (props.viewport.windowWidth - width.value) / 2,
    y: event.detail?.y ?? event.clientY ?? height.value - 54
  }
  if (keyboard || systemMotionOff.value) {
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
function maskStyle(tab: string) {
  if (tab !== incoming.value)
    return { left: '0px', top: '0px', width: width.value + 'px', height: height.value + 'px' }
  return {
    left: origin.value.x + 'px',
    top: origin.value.y + 'px',
    width: (expanded.value ? origin.value.radius * 2 : 36) + 'px',
    height: (expanded.value ? origin.value.radius * 2 : 36) + 'px'
  }
}
function contentStyle(tab: string) {
  return {
    width: width.value + 'px',
    height: height.value + 'px',
    left: tab === incoming.value ? `calc(50% - ${origin.value.x}px)` : '0px',
    top: tab === incoming.value ? `calc(50% - ${origin.value.y}px)` : '0px'
  }
}
function rememberScroll(tab: string, event: { detail: { scrollTop: number } }) {
  scrollPositions[tab as MemberTab] = event.detail.scrollTop
}
provide<MemberTabsContext>(MEMBER_TABS, {
  requested,
  shown: computed(() => props.visible),
  epoch: computed(() => props.epoch),
  cache,
  backHandlers,
  overlays,
  choose
})
watch(
  () => props.visible,
  (visible) => {
    if (!visible && incoming.value) settle(queued?.tab || incoming.value)
  }
)
watch(
  () => props.epoch,
  () => syncAddress()
)
watch(
  () => [width.value, height.value],
  () => {
    if (incoming.value) settle(queued?.tab || incoming.value)
  }
)
watch(
  () => user.profile?.id,
  () => {
    if (incoming.value) settle(queued?.tab || incoming.value)
    cache.clear()
    for (const tab of tabs) delete scrollPositions[tab.key as MemberTab]
    ownerVersion.value++
  }
)
onMounted(syncAddress)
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
  clearTimeout(timer)
  cache.clear()
  // #ifdef H5
  preference.removeEventListener('change', updatePreference)
  // #endif
})
defineExpose({ back: () => backHandlers.get(requested.value)?.() || false })
</script>
<style scoped>
.member-tabs {
  position: relative;
  width: 100%;
  max-width: 480px;
  margin: 0 auto;
  overflow: hidden;
  background: var(--color-ground);
  color: var(--color-text);
}
.member-tab-window {
  position: absolute;
  overflow: hidden;
}
.member-tab-window.is-revealing {
  z-index: 2;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  transition:
    width var(--reveal-duration) cubic-bezier(0.77, 0, 0.175, 1),
    height var(--reveal-duration) cubic-bezier(0.77, 0, 0.175, 1);
}
.member-tab-window.has-overlay {
  z-index: 20;
}
.member-tabs--switching .is-current {
  pointer-events: none;
}
.member-tab-viewport {
  position: absolute;
  transform: translateZ(0);
}
.member-tab-scroll {
  width: 100%;
  height: 100%;
}
@media (prefers-reduced-motion: reduce) {
  .member-tab-window.is-revealing {
    transition: none;
  }
}
</style>
