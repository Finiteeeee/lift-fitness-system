<template>
  <view class="app-dock" :class="{ 'app-dock--above-tabs': aboveTabs }"><slot /></view>
</template>
<script setup lang="ts">
// WeChat components share page primitives and forward root layout classes without a host box.
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
defineProps<{ aboveTabs?: boolean }>()
</script>
<style scoped>
.app-dock {
  position: fixed;
  z-index: 10;
  bottom: max(24px, env(safe-area-inset-bottom));
  left: 50%;
  width: calc(100% - 40px);
  max-width: 440px;
  transform: translateX(-50%);
}
.app-dock--above-tabs {
  bottom: calc(112px + env(safe-area-inset-bottom));
}
/* #ifndef H5 */
.app-dock {
  bottom: calc(24px + var(--safe-area-bottom, 0px));
}
.app-dock--above-tabs {
  bottom: calc(112px + var(--safe-area-bottom, 0px));
}
/* #endif */
</style>
