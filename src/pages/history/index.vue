<template>
  <AppPage class="history-page" tab="mine">
    <view class="history-tools"
      ><AppBackButton
        class="history-back"
        :label="fromWorkout ? '返回本次训练' : '返回我的'"
        inline
        @click="goBack"
      /><button class="history-refresh" :disabled="loading" @click="load(false)">刷新</button></view
    >
    <view class="page-header"
      ><text class="page-title">训练历史</text
      ><text class="page-subtitle">{{
        total === null ? '回看每一次完成的训练' : `已完成 ${total} 场训练`
      }}</text></view
    >
    <text class="history-note">按完成时间倒序；未完成训练和未关联场次的旧记录不在此列。</text>
    <AppCard v-if="error" class="history-message"
      ><text>{{ error }}</text
      ><button class="secondary-button history-retry" @click="load(failedMore)">
        重新加载
      </button></AppCard
    >
    <AppCard v-if="loading && !items.length" class="history-message">正在读取训练历史…</AppCard>
    <AppCard v-else-if="!error && !items.length" class="history-message"
      ><text class="empty-title">还没有完成的训练</text
      ><text class="page-subtitle">完成一次训练并保存后，就能在这里回看动作与负荷。</text
      ><button class="secondary-button" @click="goTrain">去今日训练</button></AppCard
    >
    <view class="history-list">
      <AppCard
        v-for="item in items"
        :key="item.id"
        class="history-card"
        interactive
        @click="open(item.id)"
      >
        <view class="history-card-top"
          ><text class="history-date">{{ time(item.completedAt) }}</text
          ><text class="history-link">查看详情</text></view
        >
        <text class="history-name">{{ item.planName }}</text>
        <text v-if="item.completedSets != null" class="history-completion"
          >{{ item.completionType === 'PARTIAL' ? '提前结束' : '全部完成' }} · 完成
          {{ item.completedSets }}/{{ item.plannedSets }} 组</text
        >
        <view class="history-metrics"
          ><text>{{ item.actionCount }} 个动作</text
          ><text class="history-volume"
            >{{ volume(item.totalVolume) }} <text class="history-unit">kg 容量</text></text
          ></view
        >
      </AppCard>
    </view>
    <button
      v-if="total !== null && page * 10 < total"
      class="secondary-button history-more"
      :disabled="loading"
      @click="load(true)"
    >
      {{ loading ? '正在加载…' : '加载更多训练' }}
    </button>
    <text v-else-if="items.length" class="history-end">已显示全部训练</text>
  </AppPage>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import { getWorkoutHistory, type WorkoutHistoryItem } from '../../api/workout'
import { useUserStore } from '../../store/user'
const user = useUserStore()
const items = ref<WorkoutHistoryItem[]>([]),
  total = ref<number | null>(null),
  page = ref(0),
  loading = ref(false),
  error = ref(''),
  failedMore = ref(false)
const time = (value: string) => value.replace('T', ' ').slice(0, 16)
const volume = (value: number) =>
  Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })
const fromWorkout = ref(false)
onShow(() => {
  const pages = getCurrentPages()
  fromWorkout.value = pages[pages.length - 2]?.route === 'pages/workout/index'
  if (!user.profile) {
    uni.redirectTo({ url: '/pages/login/login' })
    return
  }
  if (user.profile.role !== 'MEMBER') {
    error.value = '训练历史仅供会员查看'
    return
  }
  void load(false)
})
async function load(more: boolean) {
  if (loading.value || user.profile?.role !== 'MEMBER') return
  const memberId = user.profile.id
  loading.value = true
  error.value = ''
  failedMore.value = more
  try {
    const result = await getWorkoutHistory(more ? page.value + 1 : 1)
    if (user.profile?.id !== memberId) return
    items.value = more
      ? [...new Map([...items.value, ...result.items].map((item) => [item.id, item])).values()]
      : result.items
    page.value = result.page
    total.value = result.total
  } catch (e) {
    error.value = e instanceof Error ? e.message : '历史读取失败，请重试'
  } finally {
    loading.value = false
  }
}
const open = (id: number) => uni.navigateTo({ url: `/pages/history/detail?sessionId=${id}` })
function goBack() {
  if (fromWorkout.value) uni.navigateBack()
  else uni.redirectTo({ url: '/pages/mine/index' })
}
const goTrain = () => uni.redirectTo({ url: '/pages/index/index' })
</script>
<style scoped>
.history-tools,
.history-card-top,
.history-metrics {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.history-tools {
  margin-bottom: 20px;
}
.history-refresh {
  margin: 0;
  padding: 10px 16px;
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  /* #ifdef H5 */
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  /* #endif */
  border: 1px solid var(--color-edge);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  color: var(--color-accent);
  font-size: 13px;
}
.history-note {
  display: block;
  margin: -4px 0 22px;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.8;
}
.history-list {
  display: flex;
  flex-direction: column;
}
.history-card {
  padding: 22px 20px;
  margin-bottom: 14px;
}
.history-date {
  color: var(--color-muted);
  font-size: 12px;
}
.history-link {
  color: var(--color-accent);
  font-size: 12px;
}
.history-name {
  display: block;
  margin: 14px 0 18px;
  color: var(--color-text);
  font-size: 20px;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.history-metrics {
  color: var(--color-muted);
  font-size: 13px;
}
.history-volume {
  color: var(--color-text);
  font-size: 22px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.history-unit {
  color: var(--color-muted);
  font-size: 12px;
  font-weight: 400;
}
.history-message {
  display: flex;
  flex-direction: column;
  padding: 24px;
  margin-bottom: 16px;
}
.history-message .secondary-button {
  margin-top: 16px;
}
.history-more {
  width: 100%;
}
.history-end {
  display: block;
  margin: 16px 0;
  color: var(--color-muted);
  text-align: center;
  font-size: 12px;
}
.history-completion {
  display: block;
  margin: 8px 0;
  color: var(--color-accent);
  font-size: 12px;
}
</style>
