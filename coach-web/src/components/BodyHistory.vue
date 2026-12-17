<template>
  <section class="panel section-gap body-history">
    <div class="section-heading">
      <div>
        <h2>身体数据</h2>
        <p>会员自行测量，缺测日期不补零；不以体重变化代替训练质量。</p>
      </div>
      <el-button :loading="loading" @click="load">{{
        data ? '刷新身体数据' : '查看身体数据'
      }}</el-button>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" /><template v-if="data"
      ><el-radio-group v-model="days" @change="load"
        ><el-radio-button :value="30">30天</el-radio-button
        ><el-radio-button :value="90">90天</el-radio-button
        ><el-radio-button :value="365">365天</el-radio-button></el-radio-group
      >
      <el-radio-group v-model="metric" class="body-metrics" @change="draw"
        ><el-radio-button v-for="m in bodyMetrics" :key="m.key" :value="m.key">{{
          m.label
        }}</el-radio-button></el-radio-group
      >
      <p class="body-latest">
        {{
          model.latest
            ? '所选时段最新' +
              currentMetric.label +
              ' ' +
              model.latest.value +
              ' ' +
              currentMetric.unit +
              ' · ' +
              model.latest.date
            : '所选时段暂无' + currentMetric.label + '测量'
        }}
      </p>
      <p class="body-change">{{ bodyChange(model, metric) }}</p>
      <p v-if="model.count < 2">
        {{
          model.count === 0 ? '暂无有效测量，试试扩大时间范围。' : '只有一次有效测量，暂不连线。'
        }}
      </p>
      <div
        ref="chart"
        class="body-chart"
        :class="{ 'body-chart--empty': !model.count }"
        role="img"
        :aria-label="currentMetric.label + '折线趋势，单位' + currentMetric.unit"
      />
      <p v-if="model.count">
        纵轴 {{ model.min.toFixed(2) }}–{{ model.max.toFixed(2) }}
        {{
          currentMetric.unit
        }}，已缩放。按真实日期间隔绘制，空值断线、不补零；连线不代表缺测日期的实际数值。
      </p>
      <el-table :data="[...data.records].reverse()" empty-text="所选时段暂无测量"
        ><el-table-column prop="measuredOn" label="日期" /><el-table-column
          prop="weight"
          label="体重 kg"
        /><el-table-column label="体脂率 %"
          ><template #default="{ row }">{{ row.bodyFat ?? '—' }}</template></el-table-column
        ><el-table-column label="腰围 cm"
          ><template #default="{ row }">{{ row.waist ?? '—' }}</template></el-table-column
        ></el-table
      ></template
    >
  </section>
</template>
<script setup lang="ts">
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import {
  bodyMetrics,
  bodyTrend,
  bodyChange,
  type BodyMetricKey
} from '../../../src/utils/body-trend'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, AriaComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
echarts.use([LineChart, GridComponent, TooltipComponent, AriaComponent, CanvasRenderer])
import { request } from '../api/request'
import { ElRadioGroup, ElRadioButton } from 'element-plus'
const props = defineProps<{ memberId: number }>()
interface Row {
  measuredOn: string
  weight: number
  bodyFat: number | null
  waist: number | null
}
const data = ref<{ latest: Row | null; records: Row[] } | null>(null),
  days = ref(90),
  loading = ref(false),
  error = ref(''),
  chart = ref<HTMLElement>()
let generation = 0,
  instance: echarts.ECharts | undefined,
  observer: ResizeObserver | undefined
function dispose() {
  observer?.disconnect()
  instance?.dispose()
  instance = undefined
}
const metric = ref<BodyMetricKey>('weight')
const currentMetric = computed(() => bodyMetrics.find((m) => m.key === metric.value)!)
const model = computed(() => bodyTrend(data.value?.records || [], metric.value))
function draw() {
  instance?.setOption({
    animation: false,
    aria: { enabled: true },
    tooltip: { trigger: 'axis' },
    grid: { left: 55, right: 20, bottom: 45, top: 25 },
    xAxis: {
      show: model.value.count > 0,
      type: 'time',
      axisLabel: {
        color: '#A1A1AA',
        formatter: (value: number) => new Date(value).toISOString().slice(5, 10)
      }
    },
    yAxis: {
      show: model.value.count > 0,
      type: 'value',
      name: currentMetric.value.unit,
      min: model.value.min,
      max: model.value.max,
      axisLabel: { color: '#A1A1AA' },
      splitLine: { lineStyle: { color: '#303039' } }
    },
    series: [
      {
        type: 'line',
        data: model.value.points.map((p) => [Date.parse(p.date + 'T00:00:00Z'), p.value]),
        connectNulls: false,
        symbolSize: 7,
        itemStyle: { color: '#CCFF00' }
      }
    ]
  })
}
async function load() {
  const n = ++generation
  loading.value = true
  error.value = ''
  data.value = null
  dispose()
  try {
    const value = await request<{ latest: Row | null; records: Row[] }>(
      `/api/coach/member/${props.memberId}/body?days=${days.value}`
    )
    if (n !== generation) return
    data.value = value
    await nextTick()
    if (n !== generation || !chart.value) return
    dispose()
    instance = echarts.init(chart.value)
    draw()
    observer = new ResizeObserver(() => instance?.resize())
    observer.observe(chart.value)
  } catch (e) {
    if (n === generation) {
      data.value = null
      dispose()
      error.value = e instanceof Error ? e.message : '读取失败'
    }
  } finally {
    if (n === generation) loading.value = false
  }
}
watch(
  () => props.memberId,
  () => {
    generation++
    dispose()
    data.value = null
    error.value = ''
    loading.value = false
  }
)
onBeforeUnmount(() => {
  generation++
  dispose()
})
</script>
<style scoped>
.body-metrics {
  display: flex;
  margin-top: 16px;
}
.body-change {
  color: var(--el-color-primary);
  line-height: 1.8;
}
p {
  line-height: 1.8;
}
.body-chart {
  height: 260px;
  margin: 20px 0;
}
.body-chart--empty {
  height: 40px;
}
</style>
