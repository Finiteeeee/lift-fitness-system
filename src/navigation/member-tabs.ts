import { inject, onUnmounted, ref, watch, type Ref, type ComputedRef } from 'vue'
import { onLoad, onShow, onHide, onUnload, onResize, onBackPress } from '@dcloudio/uni-app'
import { tabs } from './tabs'

export type MemberTab = 'home' | 'plan' | 'action' | 'mine'
export interface MemberTabsContext {
  requested: ComputedRef<MemberTab>
  shown: ComputedRef<boolean>
  epoch: ComputedRef<number>
  cache: Map<string, unknown>
  backHandlers: Map<MemberTab, () => boolean>
  overlays: Ref<number>
  choose: (tab: MemberTab, event?: unknown, keyboard?: boolean) => void
}
export const MEMBER_TABS = Symbol('Lift member tabs')
export const validMemberTab = (value: unknown): value is MemberTab =>
  tabs.some((tab) => tab.key === value)
export function useMemberState<T>(tab: MemberTab, create: () => T): T {
  const host = inject<MemberTabsContext | null>(MEMBER_TABS, null)
  if (!host) return create()
  if (!host.cache.has(tab)) host.cache.set(tab, create())
  return host.cache.get(tab) as T
}
export function useMemberTab(
  tab: MemberTab,
  show: () => void,
  hide?: () => void,
  back?: () => boolean
) {
  const host = inject<MemberTabsContext | null>(MEMBER_TABS, null)
  if (!host) throw new Error('Member tab requires its shared host')
  let visible = false
  watch(
    () => [host.requested.value, host.shown.value, host.epoch.value] as const,
    ([requested, shown]) => {
      const next = requested === tab && shown
      if (visible && !next) hide?.()
      visible = next
      if (next) show()
    },
    { immediate: true }
  )
  if (back) host.backHandlers.set(tab, back)
  onUnmounted(() => {
    if (visible) hide?.()
    if (host.backHandlers.get(tab) === back) host.backHandlers.delete(tab)
  })
}
export function useMemberPage(entry: MemberTab) {
  const initial = ref<MemberTab>(entry),
    ready = ref(false),
    visible = ref(false),
    epoch = ref(0)
  const viewport = ref(uni.getWindowInfo())
  const shell = ref<{ back: () => boolean } | null>(null)
  const entryPath = tabs.find((tab) => tab.key === entry)!.path
  onLoad((query) => {
    initial.value = validMemberTab(query?.tab) ? query.tab : entry
    ready.value = true
  })
  onShow(() => {
    visible.value = true
    epoch.value++
  })
  onHide(() => (visible.value = false))
  onUnload(() => (visible.value = false))
  onResize(() => (viewport.value = uni.getWindowInfo()))
  onBackPress(() => shell.value?.back() || false)
  return { initial, ready, visible, epoch, viewport, shell, entryPath }
}
