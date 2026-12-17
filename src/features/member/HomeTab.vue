<template>
  <AppPage
    class="home-page"
    :class="{ 'home-page--repeat': today?.full && !today.draftId }"
    tab="home"
    with-action
  >
    <view class="topline">
      <view class="brand-mark" aria-hidden="true">
        <AppIcon name="bolt" :size="21" color="#000" />
      </view>
      <text class="brand-name">LIFT / DAILY</text>
      <text class="day-label">{{ dayLabel }}</text>
    </view>

    <view class="headline">
      <text class="greeting">今天的训练</text>
      <text class="page-title">{{ currentPlanName || '今天，练出新进步' }}</text>
      <text class="page-subtitle">把每一组练扎实，向目标再靠近一点。</text>
    </view>

    <AppCard class="session-strip">
      <view
        ><text class="strip-number">{{ exercises.length.toString().padStart(2, '0') }}</text
        ><text class="strip-label">个动作</text></view
      >
      <view class="strip-rule" />
      <view
        ><text class="strip-number">{{ plannedSetCount }}</text
        ><text class="strip-label">计划组数</text></view
      >
      <view class="strip-status"><view class="signal-dot" /><text>今日计划</text></view>
    </AppCard>

    <view class="section-row"
      ><text class="section-title">训练清单</text><text class="section-meta">按计划顺序</text></view
    >
    <view class="exercise-list">
      <AppCard
        v-for="(exercise, index) in exercises"
        :key="exercise.actionId"
        class="exercise-card"
      >
        <view class="exercise-index">{{ String(index + 1).padStart(2, '0') }}</view>
        <view class="exercise-info">
          <text class="exercise-name">{{ exercise.actionName }}</text>
          <text class="exercise-prescription"
            >{{ exercise.targetMuscle }}<text class="separator"> / </text>{{ exercise.sets }} 组 ×
            {{ exercise.reps }} 次</text
          >
          <view class="last-record"
            ><view class="record-dot" /><text v-if="lastRecords[exercise.actionId]"
              >上次记录　{{ lastRecords[exercise.actionId].weight }} kg ×
              {{ lastRecords[exercise.actionId].reps }} 次</text
            ><text v-else-if="lastRecordErrors[exercise.actionId]">上次记录暂不可用</text
            ><text v-else>暂无历史记录</text></view
          >
        </view>
        <view class="row-arrow" aria-hidden="true" />
      </AppCard>
      <AppCard v-if="loadingPlan || !exercises.length" class="empty-state">
        <view v-if="!loadingPlan" class="empty-icon" aria-hidden="true">
          <AppIcon name="plan" :size="27" color="#CCFF00" />
        </view>
        <view class="empty-copy">
          <text class="empty-title">{{
            loadingPlan ? '正在读取今日计划…' : '今天还没有训练计划'
          }}</text>
          <text v-if="!loadingPlan">登录并创建计划后，动作和训练记录会显示在这里。</text>
        </view>
      </AppCard>
    </view>

    <AppCard v-if="today?.full || today?.partial" class="today-result"
      ><text class="today-result-title">{{
        today.full
          ? '今日计划已完成'
          : `今日已训练 · 完成 ${today.completedSets}/${today.plannedSets} 组`
      }}</text
      ><text>{{ encouragement }}</text></AppCard
    >
    <text v-if="todayError" class="today-error">{{ todayError }}</text>
    <view class="warmup"
      ><view class="warmup-icon" aria-hidden="true">↗</view
      ><text>先热身 5–10 分钟，再开始第一组</text></view
    >
  </AppPage>
</template>

<script setup>
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import AppIcon from '../../components/ui/AppIcon.vue'
import { computed } from 'vue'
import { getTodayWorkout } from '../../api/workout'
import { dailyEncouragement } from '../../utils/daily-encouragement'
import { useMemberTab } from '../../navigation/member-tabs'
import { useHomeState } from './home-state'
import { getCurrentPlan } from '../../api/plan'
import { getLastRecord } from '../../api/record'
import { usePlanStore } from '../../store/plan'
import { useUserStore } from '../../store/user'

const {
  currentPlanName,
  today,
  todayError,
  exercises,
  lastRecords,
  lastRecordErrors,
  loadingPlan,
  selectedPlanId,
  loadVersion
} = useHomeState()
const localDate = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const dateKey = computed(() => today.value?.date || localDate())
const encouragement = computed(() => dailyEncouragement(dateKey.value))
const dayLabel = computed(
  () =>
    `${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(dateKey.value + 'T12:00:00').getDay()]} · 今日训练`
)
const plannedSetCount = computed(() => exercises.value.reduce((n, a) => n + a.sets, 0))
const userStore = useUserStore()
const planStore = usePlanStore()

useMemberTab('home', () => {
  void loadTodayPlan()
})

async function loadTodayPlan() {
  const request = ++loadVersion.value
  const userId = userStore.profile?.id
  const current = () => request === loadVersion.value && userId === userStore.profile?.id
  if (!userId) {
    currentPlanName.value = ''
    today.value = null
    todayError.value = ''
    exercises.value = []
    lastRecords.value = {}
    lastRecordErrors.value = {}
    selectedPlanId.value = null
    loadingPlan.value = false
    return
  }

  loadingPlan.value = exercises.value.length === 0
  try {
    const plan = await getCurrentPlan()
    if (!current()) return
    if (!plan) {
      currentPlanName.value = ''
      today.value = null
      todayError.value = ''
      exercises.value = []
      lastRecords.value = {}
      lastRecordErrors.value = {}
      selectedPlanId.value = null
      return
    }
    let resultToday = null
    let resultTodayError = ''
    try {
      resultToday = await getTodayWorkout(plan.id)
    } catch {
      resultTodayError = '今日训练状态暂不可用，开始时会恢复云端草稿'
    }
    if (!current()) return
    currentPlanName.value = plan.planName
    today.value = resultToday
    todayError.value = resultTodayError
    selectedPlanId.value = plan.id
    planStore.setActivePlanId(plan.id)
    const actions = plan.actions
    exercises.value = actions
    const results = await Promise.allSettled(
      actions.map((action) => getLastRecord(action.actionId))
    )
    if (!current()) return
    lastRecords.value = Object.fromEntries(
      results.flatMap((result, index) =>
        result.status === 'fulfilled' && result.value
          ? [[actions[index].actionId, result.value]]
          : []
      )
    )
    lastRecordErrors.value = Object.fromEntries(
      results.flatMap((result, index) =>
        result.status === 'rejected' ? [[actions[index].actionId, true]] : []
      )
    )
  } catch (error) {
    if (!current()) return
    exercises.value = []
    lastRecords.value = {}
    lastRecordErrors.value = {}
    uni.showToast({
      title: error instanceof Error ? error.message : '今日计划加载失败',
      icon: 'none'
    })
  } finally {
    if (current()) loadingPlan.value = false
  }
}
</script>

<style scoped>
/* The completed state has a second dock row: 44px button + 8px gap + breathing room.
   Override the native page shell's inline single-row reservation as well as H5. */
.home-page--repeat {
  padding-bottom: calc(
    276px + var(--safe-area-bottom, env(safe-area-inset-bottom, 0px))
  ) !important;
}
.topline {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 32px;
}
.brand-mark {
  display: grid;
  width: 38px;
  height: 38px;
  flex: none;
  place-items: center;
  border: 1px solid var(--color-accent-edge);
  border-radius: 50%;
  background: var(--color-accent);
  box-shadow:
    0 0 18px rgba(204, 255, 0, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.45);
}
.brand-name {
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.12em;
}
.day-label {
  margin-left: auto;
  padding: 9px 14px;
  border: 1px solid var(--color-edge);
  border-radius: var(--radius-pill);
  background: rgba(30, 30, 35, 0.92);
  color: #d1d1d6;
  font-size: 11px;
}
.headline {
  display: flex;
  flex-direction: column;
  margin-top: 36px;
}
.greeting {
  font-size: 18px;
  font-weight: 600;
}
.headline .page-title {
  margin: 5px 0 0;
  font-size: 38px;
  letter-spacing: -0.04em;
  line-height: 1.12;
}
.headline .page-subtitle {
  margin-top: 12px;
  font-size: 12px;
}
.session-strip {
  display: flex;
  align-items: center;
  gap: 15px;
  margin-top: 29px;
  padding: 16px 17px;
}
.session-strip > view:not(.strip-rule):not(.strip-status) {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.strip-number {
  font-size: 30px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.04em;
  line-height: 1;
}
.strip-label {
  color: var(--color-muted);
  font-size: 12px;
}
.strip-rule {
  width: 1px;
  height: 22px;
  background: var(--color-edge);
}
.strip-status {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-left: auto;
  padding: 7px 10px;
  border-radius: var(--radius-pill);
  background: var(--color-accent-wash);
  color: var(--color-accent);
  font-size: 12px;
  white-space: nowrap;
}
.signal-dot,
.record-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--color-accent);
}
.section-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 31px 1px 13px;
}
.section-meta {
  color: var(--color-muted);
  font-size: 11px;
}
.exercise-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.exercise-card {
  display: flex;
  min-height: 91px;
  align-items: center;
  padding: 14px;
}
.exercise-index {
  display: grid;
  width: 38px;
  height: 38px;
  flex: none;
  place-items: center;
  border: 1px solid var(--color-accent-edge);
  border-radius: 50%;
  background: var(--color-accent-wash);
  color: var(--color-accent);
  font-size: 11px;
  font-weight: 700;
}
.exercise-info {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  margin-left: 12px;
}
.exercise-name {
  font-size: 15px;
  font-weight: 650;
}
.exercise-prescription,
.last-record {
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.6;
}
.last-record {
  display: flex;
  align-items: center;
  gap: 6px;
}
.separator {
  color: var(--color-muted);
}
.row-arrow {
  width: 7px;
  height: 7px;
  flex: none;
  margin-left: 10px;
  border-top: 1.5px solid var(--color-muted);
  border-right: 1.5px solid var(--color-muted);
  transform: rotate(45deg);
}
.empty-state {
  display: flex;
  min-height: 112px;
  align-items: center;
  gap: 16px;
  padding: 20px 24px;
  border-left: 2px solid rgba(204, 255, 0, 0.52);
}
.empty-icon {
  display: grid;
  width: 50px;
  height: 50px;
  flex: none;
  place-items: center;
  border: 1px solid var(--color-accent-edge);
  border-radius: 16px;
  background: var(--color-accent-wash);
  color: var(--color-accent);
}
.empty-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
  color: var(--color-muted);
  font-size: 12px;
}
.warmup {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  color: var(--color-muted);
  font-size: 12px;
}
.warmup-icon {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 50%;
  background: var(--color-accent-wash);
  color: var(--color-accent);
}
@media (max-width: 360px) {
  .session-strip {
    gap: 10px;
    padding: 16px 12px;
  }
  .strip-number {
    font-size: 27px;
  }
  .strip-status {
    padding: 6px;
    gap: 4px;
  }
  .day-label {
    padding: 8px 10px;
  }
}
.today-result {
  margin-top: 16px;
  padding: 16px;
  color: var(--color-muted);
  font-size: 12px;
}
.today-result-title {
  display: block;
  margin-bottom: 6px;
  color: var(--color-accent);
  font-size: 15px;
  font-weight: 650;
}
.today-error {
  display: block;
  margin-top: 12px;
  color: var(--color-muted);
  font-size: 12px;
}
</style>
