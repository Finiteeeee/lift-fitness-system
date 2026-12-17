<template>
  <AppPage class="edit-page" with-action>
    <AppBackButton
      class="flow-back"
      :label="planId ? '返回计划' : '返回上一步'"
      :disabled="saving"
      @click="back"
    />
    <view class="page-header">
      <text class="page-title">编辑训练计划</text>
    </view>

    <AppCard class="name-card">
      <text class="field-label">计划名称</text>
      <input
        v-model="planName"
        class="name-input app-input"
        maxlength="100"
        :disabled="saving || loading"
        placeholder="例如：周一胸+三头"
      />
    </AppCard>

    <view class="section-heading">
      <text class="section-title">训练动作</text>
      <text class="section-count">{{ actions.length }} 个动作</text>
    </view>
    <AppCard v-if="loading" class="message-card">正在准备动作…</AppCard>
    <AppCard v-else-if="loadError" class="message-card">
      {{ loadError }}
      <button v-if="planId" class="secondary-button" @click="loadExistingPlan(planId)">重试</button>
    </AppCard>
    <view v-else class="action-list">
      <AppCard v-for="(action, index) in actions" :key="index" class="action-card">
        <view class="action-top">
          <view class="action-copy">
            <text class="action-name">{{ action.name }}</text>
            <text class="action-meta"
              >{{ action.targetMuscle }} · {{ action.equipment || '无器械' }}</text
            >
          </view>
          <button
            class="secondary-button remove-action"
            :disabled="saving || actions.length < 2"
            :aria-disabled="saving || actions.length < 2"
            :aria-label="'移除' + action.name"
            @click="actions.splice(index, 1)"
          >
            移除
          </button>
        </view>
        <view class="control-row">
          <view class="control-group">
            <text class="control-label">组数</text>
            <view class="stepper">
              <button
                class="step-button"
                role="button"
                :disabled="saving || action.sets <= 1"
                :aria-disabled="saving || action.sets <= 1"
                aria-label="减少组数"
                @click="adjust(action, 'sets', -1)"
              >
                −
              </button>
              <button
                class="step-value sets-wheel-trigger"
                role="button"
                :disabled="saving"
                :aria-label="'选择' + action.name + '组数'"
                @click="setTarget = action"
              >
                {{ action.sets }}
              </button>
              <button
                class="step-button"
                role="button"
                :disabled="saving || action.sets >= 99"
                :aria-disabled="saving || action.sets >= 99"
                aria-label="增加组数"
                @click="adjust(action, 'sets', 1)"
              >
                ＋
              </button>
            </view>
          </view>
          <view class="control-group">
            <text class="control-label">{{
              action.recordMode === 'DURATION' ? '每组秒数' : '每组次数'
            }}</text>
            <view class="stepper">
              <button class="step-button" @click="adjust(action, 'reps', -1)">−</button>
              <text class="step-value">{{ action.reps }}</text>
              <button class="step-button" @click="adjust(action, 'reps', 1)">＋</button>
            </view>
          </view>
        </view>
      </AppCard>
      <text v-if="actions.length === 1" class="section-count">计划至少保留一个动作。</text>
    </view>

    <AppDock
      ><button
        class="save-button primary-button"
        :disabled="saving || loading || !!loadError || actions.length === 0"
        @click="savePlan"
      >
        {{ saving ? '正在保存…' : '保存计划' }}
      </button></AppDock
    >
    <NumberWheel
      v-if="setTarget"
      :title="setTarget.name + ' · 组数'"
      :initial="setTarget.sets"
      :values="setChoices"
      @cancel="setTarget = null"
      @confirm="chooseSets"
    />
  </AppPage>
</template>

<script setup lang="ts">
function back() {
  uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/plan/index' }) })
}
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import AppDock from '../../components/ui/AppDock.vue'
import NumberWheel from '../../components/ui/NumberWheel.vue'
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { getActionList, type FitnessAction } from '../../api/action'
import { createPlan, getPlanDetail, updatePlan } from '../../api/plan'
import { useUserStore } from '../../store/user'
import { usePlanStore } from '../../store/plan'

interface EditableAction extends Pick<
  FitnessAction,
  'id' | 'name' | 'targetMuscle' | 'equipment' | 'recordMode'
> {
  sets: number
  reps: number
}

const userStore = useUserStore()
const planStore = usePlanStore()
const planName = ref('')
const actions = ref<EditableAction[]>([])
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const planId = ref(0)
const setTarget = ref<EditableAction | null>(null)
const setChoices = Array.from({ length: 99 }, (_, index) => index + 1)
function chooseSets(value: number) {
  if (setTarget.value && !saving.value) setTarget.value.sets = value
  setTarget.value = null
}
let returnDepth = 2

onLoad((query: Record<string, string | undefined>) => {
  if (query.from === 'action') returnDepth = 1
  if (!userStore.profile?.id) {
    uni.showModal({
      title: '请先登录',
      content: '登录后才能保存训练计划。',
      confirmText: '去登录',
      success: (result) => {
        if (result.confirm) uni.redirectTo({ url: '/pages/login/login' })
        else uni.navigateBack()
      }
    })
    return
  }
  const existingId = Number(query.planId)
  if (Number.isSafeInteger(existingId) && existingId > 0) {
    planId.value = existingId
    returnDepth = 1
    void loadExistingPlan(existingId)
    return
  }
  const ids = (query.actionIds ?? '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0)
  if (ids.length === 0) {
    loadError.value = '没有收到已选动作，请返回重新选择'
    return
  }
  void loadSelectedActions(ids)
})

async function loadExistingPlan(id: number) {
  loading.value = true
  loadError.value = ''
  try {
    const plan = await getPlanDetail(id)
    planName.value = plan.planName
    actions.value = plan.actions.map((action) => ({
      ...action,
      id: action.actionId,
      name: action.actionName
    }))
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '计划加载失败'
  } finally {
    loading.value = false
  }
}

async function loadSelectedActions(ids: number[]) {
  loading.value = true
  uni.showLoading({ title: '加载所选动作' })
  try {
    const availableActions = await getActionList()
    const byId = new Map(availableActions.map((action) => [action.id, action]))
    actions.value = ids
      .map((id) => byId.get(id))
      .filter((action): action is FitnessAction => Boolean(action))
      .map((action) => ({ ...action, sets: 4, reps: action.recordMode === 'DURATION' ? 60 : 8 }))
    if (actions.value.length !== ids.length) {
      loadError.value = '部分所选动作已不可用，请返回重新选择'
    }
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '动作加载失败'
    uni.showToast({ title: loadError.value, icon: 'none' })
  } finally {
    loading.value = false
    uni.hideLoading()
  }
}

function adjust(action: EditableAction, field: 'sets' | 'reps', amount: number) {
  if (saving.value) return
  action[field] = Math.max(1, Math.min(99, action[field] + amount))
}

async function savePlan() {
  if (saving.value || loading.value || loadError.value) return
  const userId = userStore.profile?.id
  if (!userId) {
    uni.showToast({ title: '登录状态已失效，请先登录', icon: 'none' })
    uni.redirectTo({ url: '/pages/login/login' })
    return
  }
  if (!planName.value.trim()) {
    uni.showToast({ title: '请填写计划名称', icon: 'none' })
    return
  }
  if (actions.value.length === 0) {
    uni.showToast({ title: '请返回选择训练动作', icon: 'none' })
    return
  }

  saving.value = true
  uni.showLoading({ title: '保存计划中' })
  try {
    const payload = {
      planName: planName.value.trim(),
      actions: actions.value.map((action, sortOrder) => ({
        actionId: action.id,
        sets: action.sets,
        reps: action.reps,
        sortOrder
      }))
    }
    if (planId.value) await updatePlan(planId.value, payload)
    else {
      const createdPlan = await createPlan(payload)
      if (createdPlan?.id) planStore.setActivePlanId(createdPlan.id)
    }
    uni.showToast({ title: '计划已保存', icon: 'success' })
    setTimeout(() => {
      uni.navigateBack({
        delta: returnDepth,
        fail: () => uni.redirectTo({ url: '/pages/plan/index' })
      })
    }, 350)
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '保存失败，请重试',
      icon: 'none'
    })
  } finally {
    saving.value = false
    uni.hideLoading()
  }
}
</script>

<style scoped>
.name-card {
  padding: 18px;
}
.action-card {
  padding: 18px 16px;
}
.action-top {
  display: flex;
  align-items: center;
  gap: 12px;
}
.remove-action {
  flex-shrink: 0;
  margin-left: auto;
}
.control-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--color-edge);
  flex-wrap: wrap;
}
.control-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.control-label {
  color: var(--color-muted);
  font-size: 12px;
}
.stepper {
  display: flex;
  align-items: center;
  gap: 10px;
}
.step-button {
  display: flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: 1px solid var(--color-edge);
  border-radius: 12px;
  background: var(--color-surface);
  color: var(--color-accent);
  font-size: 21px;
  line-height: 1;
}
.step-value {
  min-width: 24px;
  color: var(--color-text);
  text-align: center;
  font-size: 17px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.sets-wheel-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  margin: 0;
  padding: 0 8px;
  border: 1px solid var(--color-accent-edge);
  border-radius: 12px;
  background: var(--color-accent-wash);
  color: var(--color-accent);
  line-height: 1;
}
.step-button[disabled] {
  color: #777783;
}
</style>
