<template>
  <view
    class="app-page"
    :class="{
      'app-page--tabs': tab,
      'app-page--action': withAction,
      'app-page--android': isAndroid
    }"
    :style="pageStyle"
  >
    <view class="app-page__ambient" aria-hidden="true"
      ><view class="app-page__glow app-page__glow--top" /><view
        class="app-page__glow app-page__glow--bottom"
    /></view>
    <slot />
    <AppTabBar v-if="tab && !memberHost" :active="tab" />
  </view>
</template>

<script setup lang="ts">
// WeChat components share page primitives and forward root layout classes without a host box.
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import AppTabBar from './AppTabBar.vue'
import { inject } from 'vue'
import { MEMBER_TABS } from '../../navigation/member-tabs'
const props = defineProps<{ tab?: string; withAction?: boolean }>()
const pageStyle: Record<string, string> = {}
const memberHost = inject(MEMBER_TABS, null)
let isAndroid = false
// #ifdef APP-PLUS
isAndroid = uni.getSystemInfoSync().platform === 'android'
// #endif
// #ifndef H5
const windowInfo = uni.getWindowInfo()
pageStyle.paddingTop = `${(windowInfo.statusBarHeight || 0) + (isAndroid ? 24 : 48)}px`
pageStyle.paddingLeft = '20px'
pageStyle.paddingRight = '20px'
const safeBottom = windowInfo.safeAreaInsets?.bottom || 0
pageStyle['--safe-area-bottom'] = `${safeBottom}px`
// Some native WebViews do not resolve env() in calc(); reserve fixed navigation space explicitly.
pageStyle.paddingBottom = `${(props.tab ? (props.withAction ? 214 : 124) : props.withAction ? 116 : 40) + safeBottom}px`
// #endif
</script>

<style scoped>
.app-page {
  position: relative;
  isolation: isolate;
  min-height: 100vh;
  padding: 28px 20px 40px; /* Older Android WebViews do not support max(). */
  padding: max(28px, env(safe-area-inset-top)) 20px 40px;
  background: var(--color-ground);
  color: var(--color-text);
}
.app-page--tabs {
  padding-bottom: calc(124px + env(safe-area-inset-bottom));
}
.app-page--action {
  padding-bottom: calc(116px + env(safe-area-inset-bottom));
}
.app-page--tabs.app-page--action {
  padding-bottom: calc(214px + env(safe-area-inset-bottom));
}
.app-page__ambient {
  position: absolute;
  z-index: -1;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.app-page__glow {
  position: absolute;
  width: 300px;
  height: 300px;
  border-radius: 50%;
  /* #ifdef H5 */
  filter: blur(100px);
  /* #endif */
  pointer-events: none;
}
.app-page__glow--top {
  top: -105px;
  left: -95px;
  background: rgba(204, 255, 0, 0.3);
}
.app-page__glow--bottom {
  bottom: -145px;
  left: 50%;
  background: rgba(16, 185, 129, 0.2);
  transform: translateX(-50%);
}
/* #ifndef H5 */
.app-page {
  background: radial-gradient(ellipse at 0 0, rgba(204, 255, 0, 0.12), transparent 60%), #0d0d12;
}
.app-page__ambient {
  display: none;
}
/* #endif */
</style>
