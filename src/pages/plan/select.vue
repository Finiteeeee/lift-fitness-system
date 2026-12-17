<template>
  <AppPage class="select-page" with-action>
    <AppBackButton class="flow-back" label="返回上一步" @click="back" />
    <view class="page-header">
      <text class="page-title">挑选训练动作</text>
      <text class="page-subtitle">选择要加入计划的动作</text>
    </view>
    <ActionFilters ref="filterPanel" v-model="filters" :actions="actions" />
    <text class="selection-summary"
      >已选 {{ selectedIds.length }} 个动作，筛选不会清空已选项。</text
    >
    <AppCard v-if="loadError" class="message-card" @click="loadActions" interactive
      >{{ loadError }}，点击重试</AppCard
    >
    <AppCard v-else-if="loading" class="message-card">正在加载动作库…</AppCard>
    <AppCard v-else-if="actions.length === 0" class="message-card">暂时没有可选动作</AppCard>
    <AppCard v-else-if="filteredActions.length === 0" class="message-card"
      >没有找到相关动作</AppCard
    >
    <view v-else class="action-list">
      <AppCard
        v-for="action in filteredActions"
        :key="action.id"
        class="action-card"
        @click="toggleAction(action.id)"
        interactive
      >
        <view class="checkmark" :class="{ checked: selectedIds.includes(action.id) }">{{
          selectedIds.includes(action.id) ? '✓' : ''
        }}</view>
        <ActionImage
          size="compact"
          :muscle="action.targetMuscle"
          :src="actionVisual(action)?.frames[0]"
          :name="action.name"
          class="select-action-image action-visual"
        />
        <view class="action-info">
          <text class="action-name">{{ action.name }}</text>
          <text class="action-meta"
            >{{ action.targetMuscle }} · {{ action.equipment || '无器械' }}</text
          >
        </view>
        <button
          class="action-detail-button secondary-button"
          @click.stop="viewAction(action.id)"
          @keydown.enter.stop
          @keydown.space.stop
        >
          详情
        </button>
      </AppCard>
    </view>

    <AppDock
      ><button
        class="next-button primary-button"
        :disabled="selectedIds.length === 0"
        @click="nextStep"
      >
        下一步 · 已选 {{ selectedIds.length }} 个
      </button></AppDock
    >
  </AppPage>
</template>

<script setup lang="ts">
import { createPageNavigation } from '../../navigation/page-navigation'
const navigation = createPageNavigation(uni)
function back() {
  navigation.run('navigateBack', {
    fail: () => navigation.run('redirectTo', { url: '/pages/plan/index' })
  })
}
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import AppDock from '../../components/ui/AppDock.vue'
import { ref, computed } from 'vue'
import { onLoad, onBackPress, onShow } from '@dcloudio/uni-app'
import ActionFilters from '../../components/ActionFilters.vue'
import ActionImage from '../../components/ActionImage.vue'
import { actionVisual } from '../../utils/action-visuals'
import { defaultActionFilters, filterActions } from '../../utils/action-filters'
import { getActionList, type FitnessAction } from '../../api/action'
import { useUserStore } from '../../store/user'

const userStore = useUserStore()
const actions = ref<FitnessAction[]>([])
const selectedIds = ref<number[]>([])
const loadError = ref('')
const loading = ref(false)
const filters = ref(defaultActionFilters()),
  filterPanel = ref<InstanceType<typeof ActionFilters> | null>(null)
const filteredActions = computed(() => filterActions(actions.value, filters.value))
function viewAction(id: number) {
  navigation.run('navigateTo', { url: `/pages/action/detail?id=${id}` })
}
onShow(navigation.reset)
onBackPress(() => filterPanel.value?.close() || false)

onLoad(() => {
  if (!userStore.profile?.id) {
    uni.showModal({
      title: '请先登录',
      content: '登录后才能创建训练计划。',
      confirmText: '去登录',
      success: (result) => {
        if (result.confirm) navigation.run('redirectTo', { url: '/pages/login/login' })
        else uni.navigateBack()
      }
    })
    return
  }
  void loadActions()
})

async function loadActions() {
  loadError.value = ''
  loading.value = true
  uni.showLoading({ title: '加载动作中' })
  try {
    actions.value = await getActionList()
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '动作加载失败'
    uni.showToast({ title: loadError.value, icon: 'none' })
  } finally {
    loading.value = false
    uni.hideLoading()
  }
}

function toggleAction(actionId: number) {
  selectedIds.value = selectedIds.value.includes(actionId)
    ? selectedIds.value.filter((id) => id !== actionId)
    : [...selectedIds.value, actionId]
}

function nextStep() {
  if (selectedIds.value.length === 0) {
    uni.showToast({ title: '请至少选择一个动作', icon: 'none' })
    return
  }
  navigation.run('navigateTo', { url: `/pages/plan/edit?actionIds=${selectedIds.value.join(',')}` })
}
</script>

<style scoped>
.action-card {
  display: flex;
  min-height: 88px;
  align-items: center;
  gap: 12px;
  padding: 17px 15px;
}
.checkmark {
  display: flex;
  width: 25px;
  height: 25px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-edge);
  border-radius: 8px;
  background: var(--color-field);
  color: #101108;
  font-size: 16px;
  font-weight: 800;
}
.checkmark.checked {
  border-color: var(--color-accent);
  background: var(--color-accent);
}
.action-info {
  gap: 2px;
}
.action-name {
  font-size: 15px;
}
.selection-summary {
  display: block;
  margin: 4px 0 18px;
  color: var(--color-muted);
  font-size: 12px;
}
.select-action-image {
  width: 68px;
  height: 68px;
}
.action-detail-button {
  flex: none;
  min-width: 44px;
  padding: 6px;
  font-size: 12px;
}
</style>
