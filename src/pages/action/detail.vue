<template>
  <AppPage class="action-detail-page" with-action>
    <AppBackButton class="detail-back" label="返回动作库" :disabled="saving" @click="back" />
    <AppCard v-if="loading" class="message-card">正在读取动作…</AppCard>
    <AppCard v-else-if="error && !guide" class="message-card"
      ><text>{{ error }}</text
      ><button v-if="validId" class="secondary-button retry-detail" @click="load">
        重新加载
      </button></AppCard
    >
    <template v-if="guide">
      <view class="page-header"
        ><text class="page-title">{{ guide.action.name }}</text
        ><text class="page-subtitle"
          >{{ guide.action.targetMuscle }} · {{ guide.action.equipment }} ·
          {{ guide.action.difficulty }}</text
        ></view
      >
      <AppCard class="guide-figure">
        <text class="section-title">动作示范</text>
        <ActionImage
          size="detail"
          class="movement-figure action-visual"
          :muscle="guide.action.targetMuscle"
          :src="visual?.frames[0]"
          :name="guide.action.name"
        />
        <text class="figure-caption">静态姿势参考 · 请结合下方动作要领学习完整动作。</text>
      </AppCard>
      <AppCard class="guide-figure">
        <text class="section-title">目标肌群</text>
        <text class="target-muscles">{{ visual?.muscles || guide.action.targetMuscle }}</text>
        <ActionImage
          size="detail"
          class="muscle-figure action-visual"
          :muscle="guide.action.targetMuscle"
          anatomy
        />
        <text class="figure-caption">图中标色区域为主要训练部位。</text>
      </AppCard>
      <AppCard class="guide-copy"
        ><text class="section-title">动作要领</text
        ><view v-for="(step, index) in guide.steps" :key="index" class="guide-step"
          ><text class="step-index">{{ index + 1 }}</text
          ><text>{{ step }}</text></view
        ><text v-if="!guide.steps.length" class="guide-tip">暂无详细要领，请向教练了解动作。</text
        ><text class="guide-tip">{{ guide.tips }}</text
        ><text class="required-equipment"
          >所需器械与附件：{{ guide.action.requiredEquipment || guide.action.equipment }}</text
        ></AppCard
      >
      <AppCard class="join-settings">
        <text class="section-title">安排到当前计划</text
        ><text class="current-plan-name">{{
          currentLoading ? '正在读取当前计划…' : current?.planName || '尚未选择当前计划'
        }}</text>
        <template v-if="current && !alreadyAdded"
          ><view class="join-fields"
            ><view
              ><text class="field-label">组数</text
              ><input
                v-model="sets"
                class="app-input join-sets"
                type="number"
                :disabled="saving" /></view
            ><view
              ><text class="field-label">{{ timed ? '每组秒数' : '每组次数' }}</text
              ><input
                v-model="reps"
                class="app-input join-reps"
                type="number"
                :disabled="saving" /></view></view
          ><text class="join-note"
            >加入后从下一次新训练生效，进行中的训练清单保持不变。</text
          ></template
        >
        <text v-else-if="alreadyAdded" class="join-note"
          >此动作已在当前计划中，不会重复添加或覆盖已有组次。</text
        >
        <text v-if="!current && !alreadyAdded" class="join-note"
          >先用此动作新建一个计划，再在编辑页设置名称和组次。</text
        >
        <text v-if="currentError" class="detail-error">{{ currentError }}</text
        ><button
          v-if="currentError"
          class="secondary-button retry-current"
          :disabled="saving"
          @click="loadCurrent"
        >
          重新读取当前计划
        </button>
        <button
          v-if="current"
          class="secondary-button view-plan"
          :disabled="saving"
          @click="viewPlan"
        >
          查看当前计划
        </button>
      </AppCard>
      <button
        class="source-button secondary-button"
        :aria-expanded="showSources"
        @click="showSources = !showSources"
      >
        {{ showSources ? '收起图片来源与许可' : '图片来源与许可' }}
      </button>
      <AppCard v-if="showSources" class="guide-copy">
        <text v-if="demoSource" class="image-credit"
          >动作示范：{{ demoCredit }}。CC BY-SA 4.0。图片经过缩放、配色和压缩。</text
        >
        <text class="image-credit"
          >肌群底图：Termininja / wger。CC BY-SA 3.0。图片经过组合、着色和缩放。</text
        >
        <button class="source-button secondary-button" @click="copySources">
          复制来源与许可链接
        </button>
      </AppCard>
    </template>
    <text v-if="error && guide" class="detail-error" role="alert">{{ error }}</text>
    <AppDock v-if="guide"
      ><button
        class="primary-button add-current-action"
        :disabled="saving || currentLoading || !!currentError || alreadyAdded"
        @click="join"
      >
        {{ saving ? '正在加入…' : alreadyAdded ? '已加入当前训练计划' : '加入当前训练计划' }}
      </button></AppDock
    >
  </AppPage>
</template>
<script setup lang="ts">
import { createPageNavigation } from '../../navigation/page-navigation'
const navigation = createPageNavigation(uni)
import { computed, ref } from 'vue'
import { onLoad, onShow, onBackPress } from '@dcloudio/uni-app'
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import AppDock from '../../components/ui/AppDock.vue'
import ActionImage from '../../components/ActionImage.vue'
import { actionVisual } from '../../utils/action-visuals'
import movementCredits from '../../../assets/action-sources/movements.json'
import { getActionDetail, type ActionGuide } from '../../api/action'
import { getCurrentPlan, addCurrentPlanAction, type TrainingPlanDetail } from '../../api/plan'
import { useUserStore } from '../../store/user'
const user = useUserStore(),
  id = ref(0),
  guide = ref<ActionGuide | null>(null),
  current = ref<TrainingPlanDetail | null>(null),
  loading = ref(true),
  saving = ref(false),
  currentLoading = ref(false),
  currentError = ref(''),
  error = ref(''),
  sets = ref('3'),
  reps = ref('8')
const validId = computed(() => Number.isSafeInteger(id.value) && id.value > 0),
  timed = computed(() => guide.value?.action.recordMode === 'DURATION')
const alreadyAdded = computed(() => !!current.value?.actions.some((a) => a.actionId === id.value))
const visual = computed(() => actionVisual(guide.value?.action))
const demoSource = computed(() => movementCredits.find((c) => c.file === visual.value?.frames[0]))
const demoCredit = computed(() => demoSource.value?.author || '动作示范')
let currentRequest = 0
function back() {
  if (!saving.value)
    navigation.run('navigateBack', {
      fail: () => navigation.run('redirectTo', { url: '/pages/action/index' })
    })
}
function viewPlan() {
  navigation.run('navigateTo', { url: '/pages/plan/index' })
}
async function loadCurrent() {
  const request = ++currentRequest
  currentError.value = ''
  current.value = null
  if (!user.profile) return
  currentLoading.value = true
  try {
    const result = await getCurrentPlan()
    if (request === currentRequest) current.value = result
  } catch (e) {
    if (request === currentRequest)
      currentError.value = e instanceof Error ? e.message : '当前计划读取失败'
  } finally {
    if (request === currentRequest) currentLoading.value = false
  }
}
async function load() {
  loading.value = true
  error.value = ''
  if (!validId.value) {
    error.value = '动作编号无效'
    loading.value = false
    return
  }
  try {
    guide.value = await getActionDetail(id.value)
    reps.value = timed.value ? '30' : '8'
    await loadCurrent()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '动作读取失败'
  } finally {
    loading.value = false
  }
}
function confirm(title: string, content: string, confirmText: string) {
  return new Promise<boolean>((resolve) =>
    uni.showModal({
      title,
      content,
      confirmText,
      success: (r) => resolve(r.confirm),
      fail: () => resolve(false)
    })
  )
}
async function join() {
  if (
    !guide.value ||
    saving.value ||
    currentLoading.value ||
    currentError.value ||
    alreadyAdded.value
  )
    return
  if (!user.profile) {
    saving.value = true
    const ok = await confirm('请先登录', '登录后返回此页，即可加入你的当前训练计划。', '去登录')
    saving.value = false
    if (ok) navigation.run('navigateTo', { url: '/pages/login/login' })
    return
  }
  if (!current.value) {
    saving.value = true
    const ok = await confirm(
      '还没有当前计划',
      '可以用这个动作新建训练计划，保存后会设为当前计划。',
      '新建计划'
    )
    saving.value = false
    if (ok)
      navigation.run('navigateTo', { url: `/pages/plan/edit?actionIds=${id.value}&from=action` })
    return
  }
  const count = Number(sets.value),
    repetitions = Number(reps.value)
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 99 ||
    !Number.isInteger(repetitions) ||
    repetitions < 1 ||
    repetitions > 999
  ) {
    error.value = '组数须为1–99，次数或秒数须为1–999'
    return
  }
  const plan = current.value
  saving.value = true
  error.value = ''
  try {
    if (
      !(await confirm(
        '加入当前训练计划？',
        `将“${guide.value.action.name}”加入“${plan.planName}”：${count}组 × ${repetitions}${timed.value ? '秒' : '次'}。进行中的训练不变。`,
        '确认加入'
      ))
    )
      return
    await addCurrentPlanAction({
      expectedPlanId: plan.id,
      actionId: id.value,
      sets: count,
      reps: repetitions
    })
    await loadCurrent()
    uni.showToast({ title: '已加入当前计划' })
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加入失败，请重试'
    await loadCurrent()
  } finally {
    saving.value = false
  }
}
function copySources() {
  uni.setClipboardData({
    data: `动作示范：${demoCredit.value}；${demoSource.value?.source || '暂无图源'}；https://creativecommons.org/licenses/by-sa/4.0/ 。Lift进行了缩放、配色与压缩，派生图同许可。肌群底图：Termininja / wger；https://commons.wikimedia.org/wiki/File:Muscular_system.svg 和 https://commons.wikimedia.org/wiki/File:Muscular_system-back.svg；https://creativecommons.org/licenses/by-sa/3.0/ 。已组合、着色和缩放，派生图同许可。`
  })
}
const showSources = ref(false)
onLoad((query) => {
  id.value = Number(query?.id)
  void load()
})
onShow(() => {
  navigation.reset()
  if (guide.value && !saving.value) void loadCurrent()
})
onBackPress(() => saving.value)
</script>
<style scoped>
.guide-figure,
.guide-copy,
.join-settings {
  margin: 16px 0;
  padding: 20px 18px;
}
.muscle-figure,
.movement-figure {
  width: 100%;
  height: 260px;
  margin-top: 16px;
  border-radius: 16px;
}
.figure-caption,
.image-credit,
.guide-tip,
.required-equipment,
.join-note,
.current-plan-name {
  display: block;
  margin-top: 12px;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 1.7;
}
.image-credit {
  font-size: 11px;
}
.guide-step {
  display: flex;
  margin-top: 18px;
  font-size: 15px;
  line-height: 1.8;
}
.step-index {
  flex: none;
  margin-right: 12px;
  color: var(--color-accent);
  font-weight: 700;
}
.current-plan-name {
  color: var(--color-text);
  font-size: 15px;
}
.join-fields {
  display: flex;
}
.join-fields > view {
  flex: 1;
  min-width: 0;
}
.join-fields > view + view {
  margin-left: 12px;
}
.field-label {
  margin-top: 18px;
}
.join-settings .secondary-button,
.retry-detail {
  margin-top: 16px;
}
.detail-error {
  display: block;
  margin-top: 16px;
  color: #f2c3b4;
  font-size: 13px;
}
.source-button {
  width: 100%;
  font-size: 12px;
}
</style>

<style scoped>
.target-muscles {
  display: block;
  margin-top: 12px;
  color: var(--color-text);
  font-size: 15px;
  line-height: 1.8;
}
</style>
