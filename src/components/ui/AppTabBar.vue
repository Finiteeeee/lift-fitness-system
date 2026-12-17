<template>
  <view class="app-tabbar" role="navigation" aria-label="主导航">
    <button
      v-for="item in tabs"
      :key="item.key"
      class="app-tabbar__item"
      role="button"
      tabindex="0"
      :class="{ 'is-active': active === item.key }"
      :aria-label="item.label"
      :aria-current="active === item.key ? 'page' : undefined"
      @click="navigate(item, $event)"
      @keydown.enter.prevent="navigate(item, {}, true)"
      @keydown.space.prevent="navigate(item, {}, true)"
    >
      <view class="app-tabbar__icon"
        ><AppIcon :name="item.key" :color="active === item.key ? '#CCFF00' : '#A1A1AA'" /></view
      ><text>{{ item.label }}</text>
    </button>
  </view>
</template>
<script setup lang="ts">
import { createPageNavigation } from '../../navigation/page-navigation'
const navigation = createPageNavigation(uni)
// WeChat components share page primitives and forward root layout classes without a host box.
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import AppIcon from './AppIcon.vue'
import { tabs } from '../../navigation/tabs'
import { inject } from 'vue'
import { MEMBER_TABS, type MemberTabsContext, type MemberTab } from '../../navigation/member-tabs'
const host = inject<MemberTabsContext | null>(MEMBER_TABS, null)
defineProps<{ active: string }>()
let departing = false
function navigate(
  item: (typeof tabs)[number],
  event: { detail?: { x?: number; y?: number }; clientX?: number; clientY?: number },
  keyboard = false
) {
  if (host) {
    host.choose(item.key as MemberTab, event, keyboard)
    return
  }
  if (departing) return
  const pages = getCurrentPages()
  const currentRoute = pages[pages.length - 1]?.route
  if (`/${currentRoute}` === item.path) return
  departing = true
  navigation.run('redirectTo', {
    url: item.path,
    fail: () => {
      departing = false
      uni.showToast({ title: '页面未能打开，请重试', icon: 'none' })
    }
  })
}
</script>
<style scoped>
.app-tabbar {
  position: fixed;
  z-index: 9;
  bottom: max(24px, env(safe-area-inset-bottom));
  left: 50%;
  width: calc(100% - 40px);
  max-width: 440px;
  height: 70px;
  padding: 5px 12px;
  display: flex;
  align-items: center;
  justify-content: space-around;
  transform: translateX(-50%);
  border: 1px solid var(--color-edge);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  box-shadow: var(--shadow-navigation);
  /* #ifdef H5 */
  -webkit-backdrop-filter: blur(20px);
  backdrop-filter: blur(20px);
  /* #endif */
  /* #ifndef H5 */
  background: rgba(30, 30, 35, 0.96);
  /* #endif */
}
.app-tabbar__item {
  display: flex;
  min-width: 58px;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--color-muted);
  font-size: 11px;
  line-height: 1.3;
}
.app-tabbar__item::after {
  border: 0;
}
.app-tabbar__icon {
  display: flex;
  width: 38px;
  height: 36px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}
.is-active {
  color: var(--color-accent);
  font-weight: 650;
}
.is-active .app-tabbar__icon {
  background: var(--color-accent-wash);
  box-shadow: 0 0 17px rgba(204, 255, 0, 0.1);
}
/* #ifndef H5 */
.app-tabbar {
  bottom: calc(24px + var(--safe-area-bottom, 0px));
}
/* #endif */
</style>
