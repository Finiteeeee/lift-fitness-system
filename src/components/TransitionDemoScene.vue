<template>
  <view class="demo-scene" :class="'demo-scene--' + kind" :style="{ paddingTop: top + 'px' }">
    <text class="demo-scene__title">{{ kind === 'home' ? '今日训练' : '训练计划' }}</text>
    <text class="demo-scene__subtitle">{{
      kind === 'home' ? '按自己的节奏，练好每一组。' : '每个训练日，都由你来安排。'
    }}</text>
    <view v-if="kind === 'home'" class="demo-workout">
      <view class="demo-workout__heading"
        ><AppIcon name="bolt" color="#ccff00" :size="22" /><text>今日示例</text></view
      >
      <text class="demo-workout__name">上肢力量</text>
      <view v-for="item in workout" :key="item.name" class="demo-exercise"
        ><text>{{ item.name }}</text
        ><text>{{ item.sets }} 组</text></view
      >
      <view class="demo-workout__footer">动作与组数，随时按需调整</view>
    </view>
    <view v-else class="demo-plans">
      <view
        v-for="(item, index) in plans"
        :key="item.name"
        class="demo-plan"
        :class="{ 'demo-plan--current': index === 0 }"
      >
        <view class="demo-plan__heading"
          ><text>{{ item.name }}</text
          ><AppIcon name="plan" :color="index === 0 ? '#ccff00' : '#a1a1aa'" :size="22"
        /></view>
        <text class="demo-plan__detail">{{ item.detail }}</text>
        <text v-if="index === 0" class="demo-plan__tag">当前示例计划</text>
      </view>
    </view>
  </view>
</template>
<script setup lang="ts">
import AppIcon from './ui/AppIcon.vue'
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
defineProps<{ kind: 'home' | 'plan'; top: number }>()
const workout = [
  { name: '卧推', sets: 4 },
  { name: '哑铃划船', sets: 3 },
  { name: '侧平举', sets: 3 }
]
const plans = [
  { name: '练胸', detail: '卧推、上斜哑铃推举、夹胸' },
  { name: '练背', detail: '引体向上、划船、下拉' },
  { name: '练肩', detail: '推举、侧平举、反向飞鸟' }
]
</script>
<style scoped>
.demo-scene {
  width: 100%;
  height: 100%;
  padding: 0 20px 128px;
  overflow: hidden;
  color: var(--color-text);
  background: #0d0d12;
}
.demo-scene--home {
  background: radial-gradient(ellipse at 0 0, rgba(204, 255, 0, 0.16), transparent 65%), #0d0d12;
}
.demo-scene--plan {
  background:
    radial-gradient(ellipse at 100% 75%, rgba(204, 255, 0, 0.12), transparent 65%), #17171f;
}
.demo-scene__title {
  display: block;
  font-size: 32px;
  font-weight: 750;
  line-height: 1.2;
  letter-spacing: -1px;
}
.demo-scene__subtitle {
  display: block;
  margin-top: 12px;
  color: var(--color-muted);
  font-size: 14px;
}
.demo-workout {
  margin-top: 28px;
  padding: 22px;
  border: 1px solid var(--color-accent-edge);
  border-radius: 24px;
  background: rgba(204, 255, 0, 0.04);
}
.demo-workout__heading {
  display: flex;
  align-items: center;
  color: var(--color-accent);
  font-size: 13px;
}
.demo-workout__heading text {
  margin-left: 8px;
}
.demo-workout__name {
  display: block;
  margin: 18px 0 20px;
  font-size: 24px;
  font-weight: 650;
}
.demo-exercise {
  display: flex;
  justify-content: space-between;
  padding: 14px 0;
  border-top: 1px solid var(--color-edge);
  font-size: 16px;
}
.demo-exercise text + text {
  color: var(--color-muted);
  font-size: 14px;
}
.demo-workout__footer {
  padding-top: 16px;
  border-top: 1px solid var(--color-edge);
  color: var(--color-muted);
  font-size: 12px;
}
.demo-plans {
  margin-top: 28px;
}
.demo-plan {
  margin-bottom: 14px;
  padding: 18px 20px;
  border: 1px solid var(--color-edge);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.04);
}
.demo-plan--current {
  border-color: var(--color-accent-edge);
  background: rgba(204, 255, 0, 0.08);
}
.demo-plan__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 21px;
  font-weight: 650;
}
.demo-plan__detail {
  display: block;
  margin-top: 8px;
  color: var(--color-muted);
  font-size: 13px;
}
.demo-plan__tag {
  display: block;
  margin-top: 12px;
  color: var(--color-accent);
  font-size: 12px;
}
@media (max-height: 700px) {
  .demo-workout {
    margin-top: 18px;
    padding: 16px;
  }
  .demo-workout__name {
    margin: 10px 0 12px;
  }
  .demo-exercise {
    padding: 10px 0;
  }
  .demo-plans {
    margin-top: 18px;
  }
  .demo-plan {
    padding: 12px 18px;
    margin-bottom: 10px;
  }
}
</style>
