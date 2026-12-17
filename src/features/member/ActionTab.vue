<template>
  <AppPage class="action-page" tab="action">
    <view class="page-header"
      ><text class="page-title">动作库</text
      ><text class="page-subtitle">先了解动作，再加入你的训练。</text></view
    >
    <ActionFilters ref="filterPanel" v-model="filters" :actions="actions" />
    <view class="list-heading"
      ><text>全部动作 · {{ filteredActions.length }}</text
      ><button class="reset-filters" @click="filters = defaultActionFilters()">
        重置筛选
      </button></view
    >
    <AppCard v-if="loading" class="empty-state">正在读取动作库…</AppCard>
    <AppCard v-else-if="loadError" class="empty-state" @click="loadActions" interactive
      >{{ loadError }}，点击重试</AppCard
    >
    <AppCard v-else-if="filteredActions.length === 0" class="empty-state">{{
      actions.length ? '没有找到相关动作' : '暂无动作数据'
    }}</AppCard>
    <view v-else class="action-list"
      ><AppCard
        v-for="action in filteredActions"
        :key="action.id"
        class="action-card"
        interactive
        @click="detail(action.id)"
        ><ActionImage
          class="action-visual"
          :muscle="action.targetMuscle"
          :src="actionVisual(action)?.frames[0]"
          :name="action.name" /><view class="action-copy"
          ><text class="action-name">{{ action.name }}</text
          ><text class="action-meta"
            >{{ muscleLabel(action.targetMuscle) }} · {{ action.equipment || '无器械' }}</text
          ><text class="action-level"
            >{{ action.difficulty }} ·
            {{
              action.recordMode === 'DURATION'
                ? '计时'
                : action.recordMode === 'REPS_ONLY'
                  ? '自重次数'
                  : '重量与次数'
            }}</text
          ></view
        ><AppIcon name="arrow" :size="18" /></AppCard
    ></view>
  </AppPage>
</template>
<script setup lang="ts">
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import { createPageNavigation } from '../../navigation/page-navigation'
const navigation = createPageNavigation(uni)
import { computed, ref } from 'vue'
import { useMemberState, useMemberTab } from '../../navigation/member-tabs'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import AppIcon from '../../components/ui/AppIcon.vue'
import ActionImage from '../../components/ActionImage.vue'
import { actionVisual } from '../../utils/action-visuals'
import ActionFilters from '../../components/ActionFilters.vue'
import { defaultActionFilters, filterActions, muscleLabel } from '../../utils/action-filters'
import { getActionList, type FitnessAction } from '../../api/action'
const { actions, filters, loading, loadError, loaded } = useMemberState('action', () => ({
  actions: ref<FitnessAction[]>([]),
  filters: ref(defaultActionFilters()),
  loading: ref(true),
  loadError: ref(''),
  loaded: ref(false)
}))
const filterPanel = ref<InstanceType<typeof ActionFilters> | null>(null)
const filteredActions = computed(() => filterActions(actions.value, filters.value))
async function loadActions() {
  loading.value = true
  loadError.value = ''
  try {
    actions.value = await getActionList()
    loaded.value = true
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : '动作列表加载失败'
  } finally {
    loading.value = false
  }
}
function detail(id: number) {
  navigation.run('navigateTo', { url: `/pages/action/detail?id=${id}` })
}
useMemberTab(
  'action',
  () => {
    navigation.reset()
    if (!loaded.value) void loadActions()
  },
  () => {
    filterPanel.value?.close()
  },
  () => filterPanel.value?.close() || false
)
</script>
<style scoped>
.list-heading {
  margin-top: 22px;
  font-size: 15px;
}
.reset-filters {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  margin: 0;
  padding: 0 4px;
  background: transparent;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.4;
}
.action-card {
  display: flex;
  align-items: center;
  padding: 16px 14px;
}
.action-copy {
  flex: 1;
  min-width: 0;
  margin: 0 12px;
}
.action-level {
  display: block;
  margin-top: 6px;
  color: var(--color-muted);
  font-size: 11px;
}
.empty-state {
  padding: 28px 14px;
  color: var(--color-muted);
  text-align: center;
  font-size: 13px;
}
</style>
