<template>
  <AppPage class="performance-page">
    <AppBackButton label="返回我的" @click="back" />
    <view class="page-header"
      ><text class="page-title">动作成绩</text
      ><text class="page-subtitle">从每一次实际完成，看到自己的变化</text></view
    >
    <AppCard class="performance-card">
      <text v-if="error" class="performance-error">{{ error }}</text>
      <button v-if="error" class="secondary-button" @click="load">重新加载</button>
      <text v-if="loading" class="performance-note">正在读取成绩…</text>
      <template v-if="options.length">
        <picker :range="labels" :value="index" :disabled="loading" @change="choose"
          ><view class="app-input performance-picker">{{ labels[index] }} · 切换动作</view></picker
        >
        <template v-if="data && !loading">
          <view class="performance-pair"
            ><view
              ><text class="field-label">本次代表组</text
              ><text class="performance-result">{{ resultText(data.latest, mode) }}</text
              ><text class="performance-note">{{ time(data.latest?.completedAt) }}</text></view
            >
            <view
              ><text class="field-label">上次代表组</text
              ><text>{{ resultText(data.previous, mode) }}</text
              ><text class="performance-note">{{ time(data.previous?.completedAt) }}</text></view
            ></view
          >
          <text class="performance-comparison">{{
            comparison(data.latest, data.previous, mode)
          }}</text>
          <view class="performance-best"
            ><text class="field-label">{{
              mode === 'DURATION'
                ? '历史最长单组'
                : mode === 'REPS_ONLY'
                  ? '历史最多次数单组'
                  : '历史最高负重组（同重优先次数）'
            }}</text
            ><text>{{ resultText(data.best, mode) }}</text
            ><text class="performance-note">{{ time(data.best?.completedAt) }}</text></view
          >
          <text class="section-title">最近30次动作表现</text>
          <scroll-view scroll-x class="performance-chart"
            ><view class="performance-columns"
              ><view
                v-for="r in [...data.history].reverse()"
                :key="r.sessionId"
                class="performance-column"
                ><text>{{ value(r) }}</text
                ><view class="performance-track"
                  ><view
                    class="performance-bar"
                    :style="{ height: (value(r) / maximum) * 100 + '%' }" /></view
                ><text>{{ r.completedAt.slice(5, 10) }}</text></view
              ></view
            ></scroll-view
          >
          <text class="performance-note"
            >{{
              mode === 'DURATION'
                ? '每次最长单组（秒）'
                : mode === 'REPS_ONLY'
                  ? '每次最多单组次数'
                  : '每次最高负重（kg），请结合下方次数一起看'
            }}；从零起绘制，仅含真实训练。</text
          >
          <view v-for="r in data.history" :key="r.sessionId" class="performance-row"
            ><text>{{ time(r.completedAt) }}</text
            ><text>{{ resultText(r, mode) }} · 完成{{ r.completedSets }}组</text></view
          >
          <text class="performance-note"
            >仅统计已结束且保存的训练，包括提前结束时已完成的组。代表组为最高负重组（同重优先次数）、最多次数组或最长计时组；历史汇总单独展示，不和逐组记录混比。</text
          >
        </template></template
      ><text v-else-if="!loading && !error" class="performance-note"
        >还没有可比较的动作成绩。保存一次训练后再来看看。</text
      >
    </AppCard></AppPage
  >
</template>
<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import {
  getPerformance,
  getPerformanceOptions,
  type Performance,
  type PerformanceOption,
  type PerformancePoint
} from '../../api/performance'
import { modeLabel, resultText, comparison } from '../../utils/performance'
import { useUserStore } from '../../store/user'
const options = ref<PerformanceOption[]>([]),
  index = ref(0),
  data = ref<Performance | null>(null),
  loading = ref(false),
  error = ref('')
const labels = computed(() => options.value.map((o) => o.name + ' · ' + modeLabel(o.mode))),
  mode = computed(() => options.value[index.value]?.mode || 'WEIGHT_REPS')
const value = (p: PerformancePoint) =>
  Number(
    mode.value === 'DURATION' ? p.durationSeconds : mode.value === 'REPS_ONLY' ? p.reps : p.weight
  )
const maximum = computed(() => Math.max(1, ...(data.value?.history.map(value) || [])))
const time = (t?: string) => (t ? t.replace('T', ' ').slice(0, 16) : '暂无记录')
let generation = 0
async function load() {
  const n = ++generation
  loading.value = true
  error.value = ''
  data.value = null
  try {
    options.value = await getPerformanceOptions()
    index.value = Math.min(index.value, Math.max(0, options.value.length - 1))
    const result = options.value.length ? await getPerformance(options.value[index.value]) : null
    if (n === generation) data.value = result
  } catch (e) {
    if (n === generation) error.value = e instanceof Error ? e.message : '读取失败，请重试'
  } finally {
    if (n === generation) loading.value = false
  }
}
function choose(e: { detail: { value: string } }) {
  index.value = Number(e.detail.value)
  void load()
}
function back() {
  uni.redirectTo({ url: '/pages/mine/index' })
}
onUnload(() => generation++)
onLoad(() => {
  if (useUserStore().profile?.role !== 'MEMBER') {
    uni.redirectTo({ url: '/pages/login/login' })
    return
  }
  void load()
})
</script>
<style scoped>
.page-header {
  margin-top: 24px;
}
.performance-card {
  padding: 22px 16px;
}
.performance-picker {
  display: flex;
  align-items: center;
  font-size: 14px;
  white-space: normal;
  height: auto;
  min-height: 50px;
  padding: 12px;
}
.performance-note {
  display: block;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.8;
  margin: 12px 0;
}
.performance-error {
  color: #f2c3b4;
}
.performance-pair > view {
  margin-top: 24px;
}
.performance-result {
  font-size: 28px;
  font-weight: 700;
  display: block;
}
.performance-comparison {
  display: block;
  color: var(--color-accent);
  line-height: 1.8;
  margin: 24px 0;
}
.performance-best {
  border-top: 1px solid var(--color-edge);
  padding-top: 20px;
  margin-bottom: 24px;
}
.performance-row {
  display: flex;
  flex-direction: column;
  padding: 16px 0;
  border-bottom: 1px solid var(--color-edge);
  font-size: 13px;
  line-height: 1.8;
}
.performance-chart {
  width: 100%;
  margin-top: 20px;
}
.performance-columns {
  display: flex;
}
.performance-column {
  width: 56px;
  flex: none;
  text-align: center;
  color: var(--color-muted);
  font-size: 11px;
}
.performance-track {
  height: 96px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  margin: 8px 0;
  border-bottom: 1px solid var(--color-edge);
}
.performance-bar {
  width: 16px;
  background: var(--color-accent);
  border-radius: 4px 4px 0 0;
}
</style>
