<template>
  <div
    ref="container"
    class="activity-chart"
    role="img"
    :aria-label="label || '近七日已完成训练容量，单位kg'"
  ></div>
</template>
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, AriaComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
echarts.use([BarChart, GridComponent, TooltipComponent, AriaComponent, CanvasRenderer])
const props = defineProps<{ data: { date: string; volume: number }[]; label?: string }>(),
  container = ref<HTMLDivElement>()
let chart: echarts.ECharts | undefined, observer: ResizeObserver | undefined
let resizeFrame = 0
function draw() {
  chart?.setOption({
    animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    aria: { enabled: true },
    tooltip: { trigger: 'axis' },
    grid: { left: 8, right: 12, top: 16, bottom: 10, containLabel: true },
    xAxis: {
      type: 'category',
      data: props.data.map((d) => d.date.slice(5)),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: '#A1A1AA' }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { color: '#A1A1AA' },
      splitLine: { lineStyle: { color: '#2C2C35' } }
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 22,
        itemStyle: { color: '#CCFF00', borderRadius: [4, 4, 0, 0] },
        data: props.data.map((d) => d.volume)
      }
    ]
  })
}
onMounted(() => {
  if (container.value) {
    chart = echarts.init(container.value)
    draw()
    observer = new ResizeObserver(() => {
      // Resize outside the observer delivery cycle to avoid synchronous layout feedback loops.
      if (resizeFrame) cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0
        chart?.resize()
      })
    })
    observer.observe(container.value)
  }
})
watch(() => props.data, draw, { deep: true })
onBeforeUnmount(() => {
  observer?.disconnect()
  if (resizeFrame) cancelAnimationFrame(resizeFrame)
  chart?.dispose()
})
</script>
