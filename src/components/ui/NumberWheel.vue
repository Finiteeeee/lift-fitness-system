<template>
  <view class="number-wheel wot-theme-dark">
    <view
      class="number-wheel__backdrop"
      aria-hidden="true"
      @click="$emit('cancel')"
      @touchmove.stop.prevent
    />
    <view class="number-wheel__sheet" role="dialog" aria-modal="true" :aria-label="title">
      <view class="number-wheel__toolbar">
        <button role="button" @click="$emit('cancel')">取消</button>
        <text>{{ title }}</text>
        <button role="button" class="number-wheel__confirm" :disabled="moving" @click="confirm">
          {{ confirmText }}
        </button>
      </view>
      <wd-picker-view
        :model-value="String(initial)"
        :columns="columns"
        @update:model-value="selected = String($event)"
        @pickstart="moving = true"
        @pickend="moving = false"
      />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
const props = withDefaults(
  defineProps<{ title: string; initial: number; values: number[]; confirmText?: string }>(),
  { confirmText: '确认' }
)
const emit = defineEmits<{ confirm: [value: number]; cancel: [] }>()
const selected = ref(String(props.initial))
const moving = ref(false)
const columns = computed(() =>
  [...new Set([...props.values, props.initial])].sort((a, b) => a - b).map(String)
)
function confirm() {
  if (!moving.value && columns.value.includes(selected.value))
    emit('confirm', Number(selected.value))
}
</script>

<style>
.number-wheel {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  --wot-dark-background2: #19191f;
  --wot-dark-background4: #2b2b32;
  --wot-dark-color: #f5f5f7;
  --wot-picker-mask: linear-gradient(180deg, #19191f, transparent 42%, transparent 58%, #19191f);
}
.number-wheel__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
}
.number-wheel__sheet {
  position: relative;
  width: 100%;
  max-width: 480px;
  padding-bottom: env(safe-area-inset-bottom);
  background: #19191f;
  border-radius: 20px 20px 0 0;
}
.number-wheel__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  color: #f5f5f7;
  font-size: 16px;
}
.number-wheel__toolbar button {
  margin: 0;
  padding: 0 12px;
  min-height: 44px;
  background: transparent;
  color: #a1a1aa;
  font-size: 14px;
}
.number-wheel__toolbar .number-wheel__confirm {
  color: #ccff00;
}
.number-wheel__toolbar .number-wheel__confirm[disabled] {
  color: #777783;
}
.number-wheel__toolbar button::after {
  border: 0;
}
</style>
