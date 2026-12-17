<template>
  <view class="volume-trend">
    <view class="trend-columns">
      <view v-for="point in points" :key="point.date" class="trend-column">
        <text class="trend-value">{{ format(point.volume) }}</text>
        <view class="trend-track"
          ><view class="trend-bar" :style="{ height: height(point.volume) + '%' }"></view
        ></view>
        <text class="trend-date">{{ point.date.slice(5) }}</text>
      </view>
    </view>
    <text v-if="points.every((p) => Number(p.volume) === 0)" class="trend-empty">{{
      emptyLabel || '近7日暂无已完成训练的负重容量'
    }}</text>
  </view>
</template>
<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ emptyLabel?: string; points: { date: string; volume: number }[] }>()
const max = computed(() => Math.max(1, ...props.points.map((p) => Number(p.volume))))
const height = (value: number) =>
  Number(value) === 0 ? 0 : Math.max(2, (Number(value) / max.value) * 100)
const format = (value: number) =>
  Number(value) >= 10000
    ? (Number(value) / 1000).toFixed(1) + 'k'
    : Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })
</script>
<style scoped>
.trend-columns {
  display: flex;
  gap: 5px;
  justify-content: space-between;
}
.trend-column {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 8px;
}
.trend-track {
  height: 96px;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  border-bottom: 1px solid var(--color-edge);
}
.trend-bar {
  width: 16px;
  max-width: 70%;
  background: var(--color-accent);
  border-radius: 4px 4px 0 0;
}
.trend-value,
.trend-date {
  color: var(--color-muted);
  font-size: 10px;
  white-space: nowrap;
}
.trend-value {
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}
.trend-empty {
  display: block;
  margin-top: 14px;
  color: var(--color-muted);
  font-size: 12px;
}
</style>
