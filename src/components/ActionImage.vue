<template>
  <view
    class="action-image"
    :class="['action-image--' + size, { 'action-image--anatomy': anatomy }]"
  >
    <image
      v-if="!failed && imagePath"
      class="action-image__picture"
      :src="imagePath"
      mode="aspectFit"
      :aria-label="(name || label || '动作') + (anatomy ? '目标肌群位置示意' : '静态动作示范')"
      @error="failed = true"
      lazy-load
    />
    <view v-else class="action-image__empty">
      <AppIcon name="action" :size="28" />
      <text class="action-image__note">{{ anatomy ? '肌群图暂不可用' : '示范图暂不可用' }}</text>
    </view>
  </view>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { muscleLabel } from '../utils/action-filters'
import AppIcon from './ui/AppIcon.vue'
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
const props = withDefaults(
  defineProps<{
    muscle: string
    src?: string | null
    name?: string
    anatomy?: boolean
    size?: 'thumbnail' | 'compact' | 'detail'
  }>(),
  { anatomy: false, size: 'thumbnail' }
)
const failed = ref(false)
const label = computed(() => muscleLabel(props.muscle))
const map: Record<string, string> = {
  胸: 'chest',
  背: 'back',
  腿: 'legs',
  肩: 'shoulders',
  手臂: 'arms',
  核心: 'core'
}
// A failed demo must never become an unrelated anatomy picture.
const imagePath = computed(() =>
  props.anatomy
    ? map[label.value]
      ? '/static/action-images/muscles/' + map[label.value] + '.png'
      : ''
    : props.src?.startsWith('/static/action-images/movements/')
      ? props.src
      : ''
)
watch(
  () => [props.muscle, props.src, props.anatomy],
  () => {
    failed.value = false
  }
)
</script>
<style scoped>
.action-image {
  position: relative;
  width: 100px;
  height: 100px;
  flex: none;
  border-radius: 16px;
  overflow: hidden;
  background: #202329;
  border: 1px solid rgba(255, 255, 255, 0.06);
}
.action-image--anatomy {
  background: #eceee9;
}
.action-image--compact {
  width: 68px;
  height: 68px;
}
.action-image--detail {
  width: 100%;
  height: 260px;
  margin-top: 16px;
}
.action-image__picture {
  display: block;
  width: 100%;
  height: 100%;
}
.action-image__empty {
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
  flex-direction: column;
}
.action-image__note {
  margin-top: 6px;
  color: #b6bdc6;
  font-size: 10px;
}
</style>
