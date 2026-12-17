<template>
  <AppDock above-tabs
    ><button v-if="today?.full && !today.draftId" class="repeat-button" @click="startWorkout">
      再练一次</button
    ><button
      class="start-button primary-button"
      :disabled="today?.full && !today.draftId"
      :aria-disabled="today?.full && !today.draftId"
      @click="startWorkout"
    >
      <text>{{ today?.draftId ? '继续训练' : today?.full ? '今日已训练完成' : '开始训练' }}</text
      ><AppIcon name="arrow" :size="18" color="#000" /></button
  ></AppDock>
</template>
<script setup>
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import AppDock from '../../components/ui/AppDock.vue'
import AppIcon from '../../components/ui/AppIcon.vue'
import { useHomeState } from './home-state'
import { useUserStore } from '../../store/user'
const { today, selectedPlanId } = useHomeState()
const userStore = useUserStore()

function startWorkout() {
  if (!userStore.profile?.id) {
    uni.showModal({
      title: '请先登录',
      content: '登录后即可开始并保存训练记录。',
      confirmText: '去登录',
      success: (result) => {
        if (result.confirm) uni.navigateTo({ url: '/pages/login/login' })
      }
    })
    return
  }
  if (!selectedPlanId.value) {
    uni.showToast({ title: '请先创建训练计划', icon: 'none' })
    uni.navigateTo({ url: '/pages/plan/index' })
    return
  }
  uni.navigateTo({ url: `/pages/workout/index?planId=${selectedPlanId.value}` })
}
</script>
<style scoped>
.start-button {
  height: 56px;
}
.repeat-button {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  margin: 0 0 8px auto;
  padding: 0 12px;
  min-height: 44px;
  line-height: 1.5;
  background: #202127;
  color: var(--color-accent);
  font-size: 12px;
  border: 1px solid var(--color-edge);
  border-radius: 99px;
}
</style>
