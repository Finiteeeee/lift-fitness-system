<template>
  <view class="action-filters">
    <view class="search-box"
      ><AppIcon name="search" :size="18" /><input
        class="search-input"
        :value="modelValue.keyword"
        placeholder="搜索动作、肌群或器械"
        @input="update('keyword', $event.detail.value)"
    /></view>
    <view class="filter-row"
      ><button
        v-for="muscle in ['全部', ...muscleLabels]"
        :key="muscle"
        class="filter"
        :class="{ active: modelValue.muscle === muscle }"
        :aria-pressed="modelValue.muscle === muscle"
        @click="update('muscle', muscle)"
      >
        {{ muscle }}
      </button></view
    >
    <view class="filter-selects"
      ><button class="filter-select equipment-filter" @click="sheet = 'equipment'">
        <text>{{ modelValue.equipment }}</text
        ><view class="filter-chevron" /></button
      ><button class="filter-select difficulty-filter" @click="sheet = 'difficulty'">
        <text>{{ modelValue.difficulty }}</text
        ><view class="filter-chevron" /></button
      ><button class="filter-select sort-filter" @click="sheet = 'sort'">
        <text>{{ sortLabel }}</text
        ><view class="filter-chevron" /></button
    ></view>
    <SelectSheet
      :visible="!!sheet"
      :title="sheet === 'equipment' ? '选择器械' : sheet === 'difficulty' ? '选择等级' : '排序方式'"
      :value="modelValue[sheet] || ''"
      :options="choices"
      @close="sheet = ''"
      @select="select"
    />
  </view>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './ui/AppIcon.vue'
import SelectSheet from './ui/SelectSheet.vue'
import { muscleLabels } from '../utils/action-filters'
import type { FitnessAction } from '../api/action'
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
interface Filters {
  keyword: string
  muscle: string
  equipment: string
  difficulty: string
  sort: string
}
const props = defineProps<{ modelValue: Filters; actions: FitnessAction[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: Filters] }>()
const sheet = ref('')
const sorts = [
  { value: 'default', label: '默认顺序' },
  { value: 'easy', label: '入门优先' },
  { value: 'name', label: '名称排序' }
]
const sortLabel = computed(
  () => sorts.find((item) => item.value === props.modelValue.sort)?.label || '默认顺序'
)
const choices = computed(() =>
  sheet.value === 'sort'
    ? sorts
    : (sheet.value === 'equipment'
        ? ['全部器械', ...new Set(props.actions.map((a) => a.equipment).filter(Boolean))]
        : ['全部等级', '初级', '中级', '高级']
      ).map((value) => ({ value, label: value }))
)
function update(key: string, value: string) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}
function select(value: string) {
  update(sheet.value, value)
  sheet.value = ''
}
defineExpose({
  close: () => {
    if (!sheet.value) return false
    sheet.value = ''
    return true
  }
})
</script>
<style scoped>
.search-box {
  display: flex;
  height: 50px;
  align-items: center;
  padding: 0 14px;
  border: 1px solid var(--color-edge);
  border-radius: var(--radius-control);
  background: var(--color-surface);
}
.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  margin-left: 11px;
  color: var(--color-text);
  font-size: 14px;
}
.filter-row {
  display: flex;
  flex-wrap: wrap;
  margin: 14px -4px 10px;
}
.filter {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  margin: 4px;
  padding: 8px 13px;
  border: 1px solid var(--color-edge);
  border-radius: var(--radius-pill);
  background: var(--color-surface);
  color: var(--color-muted);
  font-size: 13px;
  line-height: 1.4;
}
.filter.active {
  border-color: var(--color-accent-edge);
  background: var(--color-accent-wash);
  color: var(--color-accent);
  font-weight: 700;
}
.filter-selects {
  display: flex;
  margin-bottom: 20px;
}
.filter-select {
  display: flex;
  flex: 1;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--color-edge);
  border-radius: 12px;
  background: var(--color-surface);
  color: var(--color-text);
  font-size: 12px;
  line-height: 1.5;
}
.filter-select + .filter-select {
  margin-left: 8px;
}
.filter-select text {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.filter-chevron {
  flex: none;
  width: 6px;
  height: 6px;
  margin: -3px 2px 0 8px;
  border: solid var(--color-muted);
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
}
</style>
