<template>
  <AppPage class="plan-page" tab="plan">
    <view class="page-header">
      <view class="heading-copy">
        <text class="page-title">训练计划</text>
      </view>
      <button class="add-button" aria-label="新建计划" @click="addPlan">＋</button>
    </view>
    <view class="intro">
      <text class="intro-sub">{{ plans.length }} 个训练计划</text>
      <button
        v-if="plans.length > 1 && !loading && !loadError"
        class="deck-toggle"
        :aria-expanded="deckOpen"
        @click="toggleDeck"
      >
        {{ deckOpen ? '收起计划' : '展开计划' }}
      </button>
    </view>

    <AppCard v-if="loadError" class="message-card" @click="loadPlans" interactive
      >{{ loadError }}，点击重试</AppCard
    >
    <AppCard v-else-if="loading" class="message-card">正在加载计划…</AppCard>
    <AppCard v-else-if="plans.length === 0" class="empty-card">
      <text class="empty-title">还没有训练计划</text>
      <text class="empty-desc">挑选动作，创建你的第一份训练计划。</text>
      <button class="empty-action primary-button" @click="addPlan">＋ 新建计划</button>
    </AppCard>
    <view v-else class="plan-list" :class="{ 'is-stacked': stacked }">
      <view
        v-for="plan in plans"
        :key="plan.id"
        class="plan-stack"
        :class="{ 'is-open': expandedId === plan.id }"
      >
        <AppCard class="plan-card">
          <button
            class="plan-summary"
            :aria-expanded="!stacked && expandedId === plan.id"
            @click="openCard(plan.id)"
          >
            <view class="plan-mark">▤</view>
            <view class="plan-copy">
              <text class="plan-name">{{ plan.planName }}</text>
              <text v-if="plan.source === 'COACH'" class="plan-date">教练定制 · 已采纳</text>
              <text class="plan-date">创建于 {{ formatDate(plan.createTime) }}</text>
            </view>
            <view class="plan-chevron" aria-hidden="true" />
          </button>
          <view class="plan-tools" :aria-hidden="stacked">
            <view class="plan-tools-clip">
              <view class="plan-controls">
                <text v-if="plan.id === planStore.activePlanId" class="current-plan">当前计划</text>
                <button
                  v-else
                  class="secondary-button"
                  :disabled="selecting"
                  @click="selectPlan(plan)"
                >
                  设为当前
                </button>
                <button class="secondary-button edit-plan-button" @click="editPlan(plan.id)">
                  编辑计划
                </button>
              </view>
            </view>
          </view>
          <view class="plan-disclosure" :aria-hidden="expandedId !== plan.id">
            <view class="plan-disclosure-clip">
              <view v-if="details[plan.id] || expandedId === plan.id" class="plan-detail">
                <button
                  v-if="detailError === plan.id"
                  class="secondary-button"
                  @click="loadDetail(plan.id)"
                >
                  动作加载失败，重试
                </button>
                <text v-else-if="!details[plan.id]">正在加载动作…</text>
                <text v-else-if="!details[plan.id].actions.length">暂无动作</text>
                <view
                  v-for="action in details[plan.id]?.actions"
                  :key="action.actionId"
                  class="plan-action"
                >
                  <text>{{ action.actionName }}</text>
                  <text
                    >{{ action.sets }} 组 × {{ action.reps }}
                    {{ action.recordMode === 'DURATION' ? '秒' : '次' }}</text
                  >
                </view>
              </view>
            </view>
          </view>
        </AppCard>
      </view>
    </view>
  </AppPage>
</template>

<script setup lang="ts">
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import { computed, ref } from 'vue'
import { useMemberState, useMemberTab } from '../../navigation/member-tabs'
import {
  getPlanDetail,
  getPlanList,
  setCurrentPlan,
  type TrainingPlan,
  type TrainingPlanDetail
} from '../../api/plan'
import { getMe } from '../../api/user'
import { useUserStore } from '../../store/user'
import { usePlanStore } from '../../store/plan'

const userStore = useUserStore()
const planStore = usePlanStore()
const {
  plans,
  loading,
  loadError,
  expandedId,
  deckOpen,
  details,
  detailError,
  selecting,
  detailRequest,
  loadVersion
} = useMemberState('plan', () => ({
  plans: ref<TrainingPlan[]>([]),
  loading: ref(false),
  loadError: ref(''),
  expandedId: ref<number | null>(null),
  deckOpen: ref(false),
  details: ref<Record<number, TrainingPlanDetail>>({}),
  detailError: ref<number | null>(null),
  selecting: ref(false),
  detailRequest: ref(0),
  loadVersion: ref(0)
}))
const stacked = computed(() => plans.value.length > 1 && !deckOpen.value)

function toggleDeck() {
  deckOpen.value = !deckOpen.value
  if (!deckOpen.value) {
    expandedId.value = null
    detailRequest.value++
  }
}

function openCard(id: number) {
  if (stacked.value) {
    deckOpen.value = true
    return
  }
  togglePlan(id)
}

function togglePlan(id: number) {
  if (expandedId.value === id) {
    expandedId.value = null
    detailRequest.value++
  } else {
    expandedId.value = id
    void loadDetail(id)
  }
}

async function loadDetail(id: number) {
  const request = ++detailRequest.value
  detailError.value = null
  try {
    const result = await getPlanDetail(id)
    if (request === detailRequest.value) details.value[id] = result
  } catch {
    if (request === detailRequest.value) detailError.value = id
  }
}

function editPlan(id: number) {
  uni.navigateTo({ url: `/pages/plan/edit?planId=${id}` })
}

useMemberTab('plan', () => {
  if (!userStore.profile?.id) {
    promptLogin()
    plans.value = []
    return
  }
  void loadPlans()
  if (expandedId.value !== null) void loadDetail(expandedId.value)
})

async function loadPlans() {
  const userId = userStore.profile?.id
  if (!userId) {
    promptLogin()
    return
  }
  const request = ++loadVersion.value
  const current = () => request === loadVersion.value && userId === userStore.profile?.id
  loading.value = plans.value.length === 0
  loadError.value = ''
  try {
    const result = await getPlanList()
    if (!current()) return
    plans.value = result
    const profile = await getMe()
    if (current()) userStore.setProfile(profile)
  } catch (error) {
    if (!current()) return
    loadError.value = error instanceof Error ? error.message : '计划加载失败'
    uni.showToast({ title: loadError.value, icon: 'none' })
  } finally {
    if (current()) loading.value = false
  }
}

function promptLogin() {
  uni.showModal({
    title: '请先登录',
    content: '登录后才能查看和创建自己的训练计划。',
    confirmText: '去登录',
    success: (result) => {
      if (result.confirm) uni.redirectTo({ url: '/pages/login/login' })
    }
  })
}

function addPlan() {
  if (!userStore.profile?.id) {
    promptLogin()
    return
  }
  uni.navigateTo({ url: '/pages/plan/select' })
}

function formatDate(value: string) {
  return value ? value.slice(0, 10) : '刚刚'
}

async function selectPlan(plan: TrainingPlan) {
  if (selecting.value || plan.id === planStore.activePlanId) return
  selecting.value = true
  try {
    await setCurrentPlan(plan.id)
    if (userStore.profile) userStore.setProfile({ ...userStore.profile, activePlanId: plan.id })
    uni.showToast({ title: '已设为今日训练', icon: 'success' })
  } catch (error) {
    uni.showToast({ title: error instanceof Error ? error.message : '计划选择失败', icon: 'none' })
  } finally {
    selecting.value = false
  }
}
</script>

<style scoped>
.page-header {
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
}
.heading-copy {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.add-button {
  display: flex;
  width: 44px;
  height: 44px;
  flex: none;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 1px solid var(--color-edge);
  border-radius: 50%;
  background: var(--color-surface);
  color: var(--color-accent);
  font-size: 26px;
}
.intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  margin: 0 2px 12px;
  color: var(--color-muted);
  font-size: 14px;
}
.intro-sub {
  font-size: 12px;
}
.deck-toggle {
  margin: 0;
  padding: 0 10px;
  min-height: 44px;
  background: transparent;
  color: var(--color-accent);
  font-size: 13px;
}
.deck-toggle::after {
  border: 0;
}
.plan-list {
  gap: 0;
  --deck-duration: 250ms;
  --deck-easing: cubic-bezier(0.16, 1, 0.3, 1);
}
.plan-stack {
  position: relative;
  transform-origin: top center;
  transition:
    transform var(--deck-duration) var(--deck-easing),
    margin-top var(--deck-duration) var(--deck-easing);
}
.plan-stack + .plan-stack {
  margin-top: 12px;
}
.is-stacked .plan-stack + .plan-stack {
  margin-top: -20px;
}
.is-stacked .plan-stack:first-child {
  transform: scale(0.96);
}
.is-stacked .plan-stack:nth-child(2):not(:last-child) {
  transform: scale(0.98);
}
.plan-card {
  position: relative;
  padding: 14px 16px 18px;
}
.is-stacked .plan-card {
  background: #202027;
}
.is-stacked .plan-stack:nth-child(odd) .plan-card {
  background: #25252c;
}
.plan-date {
  transition: opacity 150ms ease-out;
}
.is-stacked .plan-stack:not(:last-child) .plan-date {
  opacity: 0;
}
.plan-copy {
  min-width: 0;
}
.plan-name {
  overflow-wrap: anywhere;
}
.plan-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  line-height: 1.4;
}
.plan-summary::after {
  border: 0;
}
.plan-chevron {
  width: 8px;
  height: 8px;
  margin-right: 4px;
  flex: none;
  border-right: 2px solid var(--color-muted);
  border-bottom: 2px solid var(--color-muted);
  transform: translateY(-2px) rotate(45deg);
  transition: transform 220ms ease-out;
}
.is-open .plan-chevron {
  transform: translateY(2px) rotate(225deg);
}
.plan-controls,
.plan-action {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.plan-controls {
  margin-top: 12px;
}
.plan-controls button {
  flex: 1;
  margin: 0;
}
.is-stacked .plan-tools {
  display: none;
  pointer-events: none;
}
.plan-disclosure {
  display: none;
  pointer-events: none;
}
.is-open .plan-disclosure {
  display: block;
  pointer-events: auto;
}
@supports (grid-template-rows: 0fr) {
  .plan-tools,
  .is-stacked .plan-tools {
    display: grid;
    grid-template-rows: 1fr;
    transition:
      grid-template-rows var(--deck-duration) var(--deck-easing),
      visibility 0s;
  }
  .is-stacked .plan-tools {
    grid-template-rows: 0fr;
    visibility: hidden;
    transition:
      grid-template-rows var(--deck-duration) var(--deck-easing),
      visibility 0s var(--deck-duration);
  }
  .plan-disclosure,
  .is-open .plan-disclosure {
    display: grid;
    grid-template-rows: 0fr;
    visibility: hidden;
    transition:
      grid-template-rows 190ms ease-out,
      visibility 0s 190ms;
  }
  .is-open .plan-disclosure {
    grid-template-rows: 1fr;
    visibility: visible;
    transition:
      grid-template-rows 260ms cubic-bezier(0.16, 1, 0.3, 1),
      visibility 0s;
  }
  .plan-disclosure-clip,
  .plan-tools-clip {
    min-height: 0;
    overflow: hidden;
  }
}
.plan-detail {
  margin-top: 12px;
  border-top: 1px solid var(--color-edge);
  padding-top: 12px;
  color: var(--color-muted);
  font-size: 13px;
}
@media (prefers-reduced-motion: reduce) {
  .plan-stack,
  .plan-date,
  .plan-tools,
  .is-stacked .plan-tools,
  .plan-chevron,
  .plan-disclosure,
  .is-open .plan-disclosure {
    transition: none;
  }
}
.plan-action {
  padding: 6px 0;
}
.plan-action text:first-child {
  color: var(--color-text);
}
.plan-mark {
  display: grid;
  width: 44px;
  height: 44px;
  flex: none;
  place-items: center;
  border-radius: 14px;
  background: var(--color-accent-wash);
  color: var(--color-accent);
}
.current-plan {
  flex: 1;
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 600;
}
.empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 30px 20px;
  text-align: center;
}
.empty-desc {
  margin-top: 8px;
  color: var(--color-muted);
  font-size: 13px;
}
.empty-action {
  width: auto;
  min-height: 44px;
  margin-top: 20px;
}
</style>
