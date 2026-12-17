<template>
  <AppPage class="history-detail-page">
    <AppBackButton class="history-back" label="返回训练历史" @click="back" />
    <AppCard v-if="loading" class="history-message">正在读取训练详情…</AppCard>
    <AppCard v-else-if="error" class="history-message"
      ><text>{{ error }}</text
      ><button v-if="validId" class="secondary-button history-retry" @click="load">
        重新加载
      </button></AppCard
    >
    <template v-else-if="detail">
      <view class="page-header"
        ><text class="page-title">{{ detail.session.planName }}</text
        ><text class="page-subtitle"
          >{{ time(detail.session.completedAt) }}
          {{ detail.session.completionType === 'PARTIAL' ? '提前结束' : '完成' }}</text
        ></view
      >
      <AppCard class="history-summary"
        ><view
          ><text class="summary-value">{{ detail.session.actionCount }}</text
          ><text class="summary-label">完成动作</text></view
        ><view
          ><text class="summary-value">{{ volume(detail.session.totalVolume) }}</text
          ><text class="summary-label">训练容量 kg</text></view
        ></AppCard
      >
      <text v-if="detail.session.completedSets != null" class="completion-summary"
        >完成 {{ detail.session.completedSets }}/{{ detail.session.plannedSets }} 组{{
          detail.session.completionType === 'PARTIAL' ? ' · 提前结束' : ''
        }}</text
      >
      <text class="history-explanation">{{
        detail.session.recordFormat === 'SET'
          ? '以下为实际完成的每组记录，未完成组不计入成绩。'
          : '旧版按动作汇总，无法还原每一组。'
      }}</text>
      <text v-if="!detail.session.snapshotAvailable" class="history-legacy-note"
        >这次训练仅保留了实际记录。计划和动作显示当前名称。</text
      >
      <view class="section-heading"
        ><text class="section-title">实际完成</text
        ><text class="section-count">{{ detail.records.length }} 个动作</text></view
      >
      <AppCard
        v-for="(record, index) in detail.records"
        :key="record.actionId"
        class="history-record"
      >
        <text class="record-order">动作 {{ index + 1 }}</text
        ><text class="record-name">{{ record.actionName }}</text>
        <text class="record-meta"
          >{{ record.targetMuscle || '未标注肌群' }} · {{ record.equipment || '自重' }}</text
        >
        <view v-if="record.setRecords?.length" class="actual-sets"
          ><view v-for="set in record.setRecords" :key="set.clientSetId" class="actual-set"
            ><text>第 {{ set.setNumber }} 组</text
            ><text>{{
              set.recordMode === 'DURATION'
                ? set.durationSeconds + ' 秒'
                : set.recordMode === 'REPS_ONLY'
                  ? '自重 × ' + set.reps + ' 次'
                  : set.weight + ' kg × ' + set.reps + ' 次'
            }}</text></view
          ></view
        >
        <view v-else class="record-values"
          ><view
            ><text class="record-value">{{ volume(record.weight) }}</text
            ><text class="summary-label">kg 负重</text></view
          ><view
            ><text class="record-value">{{ record.sets }}</text
            ><text class="summary-label">组</text></view
          ><view
            ><text class="record-value">{{ record.reps }}</text
            ><text class="summary-label">次 / 组</text></view
          ></view
        >
        <view class="record-footer"
          ><text v-if="record.plannedSets !== null && record.plannedReps !== null"
            >开始时计划 {{ record.plannedSets }}组 × {{ record.plannedReps
            }}{{ record.setRecords?.[0]?.recordMode === 'DURATION' ? '秒' : '次' }}</text
          ><text>容量 {{ volume(record.volume) }} kg</text></view
        >
      </AppCard>
      <text class="history-explanation"
        >开始于 {{ time(detail.session.startedAt)
        }}<text v-if="detail.session.snapshotAvailable">
          这里显示训练开始时的计划名称、动作和组次。</text
        ></text
      >
    </template>
  </AppPage>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import { getWorkoutDetail, type WorkoutDetail } from '../../api/workout'
import { useUserStore } from '../../store/user'
const detail = ref<WorkoutDetail | null>(null),
  loading = ref(false),
  error = ref(''),
  id = ref(0)
const validId = computed(() => Number.isSafeInteger(id.value) && id.value > 0)
const time = (value: string) => value.replace('T', ' ').slice(0, 16)
const volume = (value: number) =>
  Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })
onLoad((query: Record<string, string | undefined>) => {
  if (!useUserStore().profile) {
    uni.redirectTo({ url: '/pages/login/login' })
    return
  }
  id.value = Number(query.sessionId)
  if (!Number.isSafeInteger(id.value) || id.value <= 0) {
    error.value = '训练场次无效，请返回历史列表'
    return
  }
  void load()
})
async function load() {
  if (loading.value || !Number.isSafeInteger(id.value) || id.value <= 0) return
  loading.value = true
  error.value = ''
  detail.value = null
  try {
    detail.value = await getWorkoutDetail(id.value)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '训练详情读取失败'
  } finally {
    loading.value = false
  }
}
const back = () =>
  uni.navigateBack({ delta: 1, fail: () => uni.redirectTo({ url: '/pages/history/index' }) })
</script>
<style scoped>
.history-message {
  padding: 24px;
}
.history-retry {
  margin-top: 16px;
}
.history-summary {
  display: flex;
  padding: 24px 20px;
}
.history-summary > view {
  flex: 1;
  min-width: 0;
}
.summary-value {
  display: block;
  font-size: 28px;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
  color: var(--color-accent);
  overflow-wrap: anywhere;
}
.summary-label {
  display: block;
  color: var(--color-muted);
  font-size: 12px;
}
.history-explanation,
.history-legacy-note {
  display: block;
  margin: 16px 0 24px;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.9;
  white-space: pre-line;
}
.history-legacy-note {
  padding: 14px;
  border: 1px solid var(--color-edge);
  border-radius: 12px;
}
.history-record {
  padding: 22px 20px;
  margin-bottom: 16px;
}
.record-order {
  color: var(--color-accent);
  font-size: 12px;
}
.record-name {
  display: block;
  margin: 5px 0;
  color: var(--color-text);
  font-size: 20px;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.record-meta {
  color: var(--color-muted);
  font-size: 12px;
}
.record-values {
  display: flex;
  margin: 22px 0;
}
.record-values > view {
  flex: 1;
  min-width: 0;
}
.record-value {
  font-size: 24px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.record-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  padding-top: 14px;
  border-top: 1px solid var(--color-edge);
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.8;
}
.completion-summary {
  display: block;
  margin-top: 16px;
  color: var(--color-accent);
  font-weight: 650;
}
.actual-sets {
  margin: 18px 0;
}
.actual-set {
  display: flex;
  justify-content: space-between;
  min-height: 44px;
  align-items: center;
  border-bottom: 1px solid var(--color-edge);
  font-size: 14px;
}
</style>
