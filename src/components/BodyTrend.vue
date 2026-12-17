<template>
  <view class="body-line-chart">
    <text v-if="model.count" class="line-scale"
      >纵轴 {{ model.min.toFixed(2) }}–{{ model.max.toFixed(2) }} {{ unit }} · 已缩放</text
    >
    <scroll-view v-if="model.count" scroll-x :scroll-left="scrollLeft" class="body-chart"
      ><view class="line-plane" :style="{ width: geometry.width + 'px' }">
        <view class="line-grid line-grid--top" /><view class="line-grid line-grid--bottom" />
        <view
          v-for="(s, i) in geometry.segments"
          :key="i"
          class="body-trend-line"
          :style="{
            left: s.x + 'px',
            top: s.y - 1 + 'px',
            width: s.length + 'px',
            transform: 'rotate(' + s.angle + 'deg)'
          }"
        />
        <view
          v-for="p in geometry.dots"
          :key="p.date"
          class="body-trend-point"
          :class="{ 'body-trend-point--active': p.index === selected }"
          :style="{ left: p.x - 4 + 'px', top: p.y - 4 + 'px' }"
        />
        <text class="line-date line-date--first">{{ model.points[0]?.date }}</text
        ><text v-if="model.points.length > 1" class="line-date line-date--last">{{
          model.points[model.points.length - 1]?.date
        }}</text>
      </view></scroll-view
    >
    <text v-if="model.count === 0" class="line-note"
      >所选时段暂无该指标测量，请补录或切换时间范围。</text
    >
    <text v-else-if="model.count === 1" class="line-note">只有一次有效测量，暂不连线。</text>
    <picker
      v-if="model.points.length"
      :range="labels"
      :value="selected"
      @change="selected = Number($event.detail.value)"
      ><view class="line-readout">{{ labels[selected] }} · 逐条查看</view></picker
    >
    <text class="line-note"
      >按真实日期间隔绘制；空值不补零、有空值的记录处断线，连线不代表未测日期的实际数值。</text
    >
  </view>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { bodyLines, type BodyModel } from '../utils/body-trend'
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
const props = defineProps<{ model: BodyModel; unit: string }>(),
  selected = ref(0)
const geometry = computed(() => bodyLines(props.model))
const scrollLeft = computed(() =>
  Math.max(0, (geometry.value.dots.find((p) => p.index === selected.value)?.x || 0) - 160)
)
const labels = computed(() =>
  props.model.points.map(
    (p) => p.date + ' · ' + (p.value === null ? '未测量' : p.value + ' ' + props.unit)
  )
)
watch(
  () => props.model,
  () => {
    selected.value = Math.max(0, props.model.points.length - 1)
  },
  { immediate: true }
)
</script>
<style scoped>
.body-line-chart {
  margin: 20px 0;
}
.line-scale,
.line-note {
  display: block;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.8;
}
.line-plane {
  position: relative;
  height: 188px;
}
.body-chart {
  width: 100%;
  margin: 12px 0;
}
.line-grid {
  position: absolute;
  left: 16px;
  right: 16px;
  height: 1px;
  background: var(--color-edge);
}
.line-grid--top {
  top: 16px;
}
.line-grid--bottom {
  top: 144px;
}
.body-trend-line {
  position: absolute;
  height: 2px;
  background: var(--color-accent);
  transform-origin: 0 50%;
  pointer-events: none;
}
.body-trend-point {
  position: absolute;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-accent);
  pointer-events: none;
}
.body-trend-point--active {
  border: 2px solid var(--color-text);
  border-radius: 50%;
}
.line-date {
  position: absolute;
  top: 156px;
  color: var(--color-muted);
  font-size: 11px;
}
.line-date--first {
  left: 16px;
}
.line-date--last {
  right: 16px;
}
.line-readout {
  border: 1px solid var(--color-edge);
  border-radius: 12px;
  padding: 12px;
  min-height: 44px;
  color: var(--color-text);
  font-size: 13px;
  margin-bottom: 12px;
}
</style>
