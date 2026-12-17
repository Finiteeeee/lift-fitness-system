<template>
  <AppPage class="body-page">
    <AppBackButton label="返回我的" :disabled="saving" @click="back" />
    <view class="page-header"
      ><text class="page-title">身体数据</text
      ><text class="page-subtitle">记录真实测量，观察长期变化</text></view
    >
    <AppCard class="body-card">
      <form :key="formKey" @submit="save">
        <text class="section-title">{{ version ? '修改测量' : '记录一次测量' }}</text>
        <text class="field-label">测量日期</text
        ><picker
          mode="date"
          :value="date"
          :end="today"
          :start="earliest"
          :disabled="saving || version > 0"
          @change="date = $event.detail.value"
          ><view class="app-input body-date">{{ date }}</view></picker
        >
        <view v-for="field in fields" :key="field.key"
          ><text class="field-label">{{ field.label }}</text
          ><input
            v-model="form[field.key]"
            :name="field.key"
            :class="['app-input', 'body-' + field.key]"
            type="digit"
            :disabled="saving"
            :placeholder="field.placeholder"
        /></view>
        <text class="body-note"
          >支持近365天补录，同一天保留一条测量；体脂率与腰围可留空。尽量在相同条件下测量。</text
        >
        <text v-if="saveError" class="body-error">{{ saveError }}</text>
        <button class="primary-button body-save" :disabled="saving" form-type="submit">
          {{ saving ? '正在保存…' : version ? '保存修改' : '保存测量' }}
        </button>
        <button v-if="version" class="secondary-button" :disabled="saving" @click="reset">
          取消修改
        </button>
      </form>
    </AppCard>
    <AppCard class="body-card">
      <view class="body-heading"
        ><text class="section-title">变化看板</text
        ><button class="secondary-button" :disabled="loading" @click="load">刷新</button></view
      >
      <view class="body-periods"
        ><button
          v-for="n in [30, 90, 365]"
          :key="n"
          class="secondary-button"
          :class="{ selected: days === n }"
          @click="changeDays(n)"
        >
          {{ n }}天
        </button></view
      >
      <view class="body-metrics"
        ><button
          v-for="m in bodyMetrics"
          :key="m.key"
          class="secondary-button body-metric"
          :class="{ selected: metric === m.key }"
          :aria-pressed="metric === m.key"
          @click="metric = m.key"
        >
          {{ m.label }}
        </button></view
      >
      <text v-if="loading" class="body-note">正在读取…</text
      ><text v-else-if="loadError" class="body-error">{{ loadError }}，请点击刷新</text>
      <template v-else-if="data"
        ><text class="body-latest">{{
          model.latest ? model.latest.value + ' ' + currentMetric.unit : '暂无测量'
        }}</text>
        <text class="body-note">{{
          model.latest
            ? '所选时段最新' + currentMetric.label + ' · ' + model.latest.date
            : '所选时段暂无' + currentMetric.label + '测量'
        }}</text>
        <text class="body-note body-change">{{ bodyChange(model, metric) }}</text>
        <BodyTrend :model="model" :unit="currentMetric.unit" />
        <text class="section-title">测量历史 · {{ data.records.length }}条</text>
        <view v-for="r in [...data.records].reverse()" :key="r.id" class="body-row"
          ><view
            ><text>{{ r.measuredOn }} · {{ r.weight }} kg</text
            ><text class="body-note"
              >体脂 {{ r.bodyFat ?? '—' }}% · 腰围 {{ r.waist ?? '—' }} cm</text
            ></view
          ><button class="secondary-button" :disabled="saving" @click="edit(r)">修改</button></view
        >
        <text v-if="!data.records.length" class="body-note"
          >所选时段暂无记录，试试扩大时间范围。</text
        >
      </template></AppCard
    ></AppPage
  >
</template>
<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad, onBackPress, onUnload } from '@dcloudio/uni-app'
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import BodyTrend from '../../components/BodyTrend.vue'
import { bodyMetrics, bodyTrend, bodyChange, type BodyMetricKey } from '../../utils/body-trend'
import { getBody, saveBody, type BodyRecord, type BodyDashboard } from '../../api/body'
import { useUserStore } from '../../store/user'
// Capture the platform facade outside event/loop scopes for native compiler compatibility.
const platform = uni
const now = new Date(),
  today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const earliestDate = new Date(now)
earliestDate.setDate(earliestDate.getDate() - 364)
const earliest = `${earliestDate.getFullYear()}-${String(earliestDate.getMonth() + 1).padStart(2, '0')}-${String(earliestDate.getDate()).padStart(2, '0')}`
const formKey = ref(0)
const date = ref(today),
  version = ref(0),
  form = ref({ weight: '', bodyFat: '', waist: '' }),
  days = ref(90),
  data = ref<BodyDashboard | null>(null),
  loading = ref(false),
  saving = ref(false),
  loadError = ref(''),
  saveError = ref('')
const fields = [
  { key: 'weight', label: '体重 kg（必填）', placeholder: '20–500，最多两位小数' },
  { key: 'bodyFat', label: '体脂率 %（选填）', placeholder: '1–75，未测量请留空' },
  { key: 'waist', label: '腰围 cm（选填）', placeholder: '30–250，未测量请留空' }
] as const
const metric = ref<BodyMetricKey>('weight')
const currentMetric = computed(() => bodyMetrics.find((m) => m.key === metric.value)!)
const model = computed(() => bodyTrend(data.value?.records || [], metric.value))
function changeDays(n: number) {
  days.value = n
  void load()
}
let request = 0
async function load() {
  const n = ++request
  loading.value = true
  loadError.value = ''
  try {
    const result = await getBody(days.value)
    if (n === request) data.value = result
  } catch (e) {
    if (n === request) loadError.value = e instanceof Error ? e.message : '读取失败'
  } finally {
    if (n === request) loading.value = false
  }
}
function reset() {
  formKey.value++
  version.value = 0
  date.value = today
  form.value = { weight: '', bodyFat: '', waist: '' }
  saveError.value = ''
}
function edit(r: BodyRecord) {
  formKey.value++
  version.value = r.version
  date.value = r.measuredOn
  form.value = {
    weight: String(r.weight),
    bodyFat: r.bodyFat == null ? '' : String(r.bodyFat),
    waist: r.waist == null ? '' : String(r.waist)
  }
  saveError.value = ''
  platform.pageScrollTo({ scrollTop: 0, duration: 200 })
}
async function save(event: { detail: { value: Record<string, string> } }) {
  if (saving.value) return
  saveError.value = ''
  const values = {} as Record<string, number | null>
  for (const f of fields) {
    const v = String(event.detail.value[f.key] ?? '').trim()
    if (!v && f.key !== 'weight') {
      values[f.key] = null
      continue
    }
    const range = f.key === 'weight' ? [20, 500] : f.key === 'bodyFat' ? [1, 75] : [30, 250]
    if (!/^\d+(\.\d{1,2})?$/.test(v) || Number(v) < range[0] || Number(v) > range[1]) {
      saveError.value = '请检查' + f.label + '，' + f.placeholder
      return
    }
    values[f.key] = Number(v)
  }
  saving.value = true
  try {
    await saveBody({
      measuredOn: date.value,
      weight: values.weight!,
      bodyFat: values.bodyFat,
      waist: values.waist,
      version: version.value
    })
    days.value = 365
    reset()
    await load()
    platform.showToast({ title: '测量已保存' })
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : '保存失败，请重试'
  } finally {
    saving.value = false
  }
}
let asking = false
function back() {
  if (saving.value || asking) return
  if (Object.values(form.value).some((v) => v.trim())) {
    asking = true
    platform.showModal({
      title: '离开身体数据？',
      complete: () => {
        asking = false
      },
      content: '尚未保存的输入不会保留。',
      success: (r) => {
        if (r.confirm) platform.redirectTo({ url: '/pages/mine/index' })
      }
    })
  } else platform.redirectTo({ url: '/pages/mine/index' })
}
onUnload(() => {
  request++
})
onBackPress(() => {
  if (saving.value || asking) return true
  if (Object.values(form.value).some((v) => v.trim())) {
    back()
    return true
  }
  return false
})
onLoad(() => {
  if (useUserStore().profile?.role !== 'MEMBER') {
    platform.redirectTo({ url: '/pages/login/login' })
    return
  }
  void load()
})
</script>
<style scoped>
.body-page .page-header {
  margin-top: 20px;
}
.field-label {
  margin-top: 18px;
}
.body-card {
  padding: 20px 16px;
  margin-top: 20px;
}
.body-date {
  display: flex;
  align-items: center;
}
.body-note {
  display: block;
  font-size: 12px;
  line-height: 1.7;
  color: var(--color-muted);
  margin: 12px 0;
}
.body-error {
  display: block;
  color: #f2c3b4;
  line-height: 1.7;
  margin: 12px 0;
}
.body-save {
  margin: 16px 0;
}
.body-heading,
.body-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.body-row {
  padding: 16px 0;
  border-bottom: 1px solid var(--color-edge);
  font-size: 14px;
}
.body-periods {
  display: flex;
  margin: 16px 0;
}
.body-periods button {
  flex: 1;
  margin-right: 8px;
}
.selected {
  color: var(--color-accent);
  border-color: var(--color-accent);
}
.body-latest {
  display: block;
  font-size: 32px;
  font-weight: 700;
}
.body-metrics {
  display: flex;
  margin: 16px 0;
}
.body-metric {
  flex: 1;
  margin-right: 8px;
}
</style>
