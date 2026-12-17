<template>
  <AppPage class="profile-page" with-action>
    <AppBackButton class="profile-back" label="返回我的" :disabled="saving" @click="back" />
    <view class="page-header"
      ><text class="page-title">训练档案</text
      ><text class="page-subtitle">选好你的目标，从适合自己的训练开始。</text></view
    >
    <AppCard v-if="loading" class="message-card">正在读取档案…</AppCard>
    <AppCard v-else-if="failed" class="message-card"
      ><text>{{ error }}</text
      ><button class="secondary-button retry-profile" @click="load">重新加载</button></AppCard
    >
    <template v-else-if="options">
      <AppCard class="profile-section">
        <text class="section-title">你的训练节奏</text>
        <text class="field-label">训练目标</text>
        <button
          class="profile-select goal-select"
          :tabindex="saving ? -1 : 0"
          :disabled="saving"
          aria-haspopup="dialog"
          @click="selector = 'goal'"
        >
          <text>{{ form.goal || '请选择目标' }}</text
          ><view class="select-chevron" aria-hidden="true" />
        </button>
        <text class="field-label">训练等级</text>
        <button
          class="profile-select level-select"
          :tabindex="saving ? -1 : 0"
          :disabled="saving"
          aria-haspopup="dialog"
          @click="selector = 'level'"
        >
          <text>{{ levelLabel }}</text
          ><view class="select-chevron" aria-hidden="true" />
        </button>
        <text class="field-label">每周可训练天数</text>
        <button
          class="profile-select days-select"
          :tabindex="saving ? -1 : 0"
          :disabled="saving"
          aria-haspopup="dialog"
          @click="selector = 'days'"
        >
          <text>{{ form.weeklyTrainingDays ? `${form.weeklyTrainingDays} 天` : '请选择天数' }}</text
          ><view class="select-chevron" aria-hidden="true" />
        </button>
      </AppCard>
      <AppCard class="profile-section">
        <text class="section-title">你能用到的器械</text
        ><text class="form-note">只选现场确实可用的器械，可以多选。</text>
        <view class="equipment-presets"
          ><button
            v-for="preset in options.equipmentPresets"
            :key="preset.label"
            class="preset-button secondary-button"
            :disabled="saving"
            @click="applyPreset(preset)"
          >
            {{ preset.label }}
          </button></view
        >
        <text v-if="presetApplied" class="form-note preset-notice"
          >已套用常见组合，请取消现场没有的器械。</text
        >
        <view v-for="group in options.equipmentGroups" :key="group.label" class="equipment-group">
          <text class="group-label">{{ group.label }}</text
          ><view class="choice-list">
            <button
              v-for="item in group.items"
              :key="item"
              class="choice-chip equipment-chip"
              :class="{ 'is-selected': form.equipment.includes(item) }"
              :aria-pressed="form.equipment.includes(item)"
              :disabled="saving"
              @click="toggle(form.equipment, item)"
            >
              {{ item }}
            </button>
          </view>
        </view>
        <view v-if="form.legacyEquipment.length" class="legacy-equipment"
          ><text class="group-label">已保留的旧资料</text
          ><text class="form-note">以下内容仍会保存。只有确认不再使用时才移除。</text
          ><view class="choice-list"
            ><button
              v-for="item in form.legacyEquipment"
              :key="item"
              class="choice-chip legacy-chip is-selected"
              :disabled="saving"
              @click="removeLegacy(item)"
            >
              {{ item }} · 移除
            </button></view
          ></view
        >
      </AppCard>
      <AppCard class="profile-section">
        <text class="section-title">需要教练关注吗？</text
        ><text class="form-note">例如某个部位不适，或有需要避开的训练。</text>
        <view class="limitation-modes choice-list"
          ><button
            class="choice-chip limitation-none"
            :class="{ 'is-selected': form.limitationMode === 'NONE' }"
            :aria-pressed="form.limitationMode === 'NONE'"
            :disabled="saving"
            @click="setLimitation('NONE')"
          >
            无特殊限制</button
          ><button
            class="choice-chip limitation-attention"
            :class="{ 'is-selected': form.limitationMode === 'ATTENTION' }"
            :aria-pressed="form.limitationMode === 'ATTENTION'"
            :disabled="saving"
            @click="setLimitation('ATTENTION')"
          >
            有需要关注的情况
          </button></view
        >
        <template v-if="form.limitationMode === 'ATTENTION'">
          <text class="field-label">关注部位（可多选）</text
          ><view class="choice-list"
            ><button
              v-for="part in limitationChoices"
              :key="part"
              class="choice-chip limitation-part"
              :class="{ 'is-selected': form.limitationParts.includes(part) }"
              :aria-pressed="form.limitationParts.includes(part)"
              :disabled="saving"
              @click="toggle(form.limitationParts, part)"
            >
              {{ part }}
            </button></view
          >
          <text class="field-label">补充说明（选填）</text
          ><textarea
            v-model="form.limitationNote"
            class="app-input profile-textarea"
            :disabled="saving"
            :maxlength="1000"
            placeholder="用自己的话描述即可，不需要填写动作名称"
          />
          <text class="form-note">这部分会交给教练评估，再为你安排训练。</text>
        </template>
      </AppCard>
    </template>
    <text v-if="error && !failed" class="profile-error" role="alert">{{ error }}</text>
    <AppDock
      ><button
        class="primary-button save-profile"
        :disabled="loading || saving || failed"
        @click="save"
      >
        {{ saving ? '正在保存…' : '保存档案' }}
      </button></AppDock
    >
    <SelectSheet
      :visible="!!selector"
      :title="sheetTitle"
      :value="sheetValue"
      :options="sheetOptions"
      @close="selector = ''"
      @select="choose"
    />
  </AppPage>
</template>
<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { onLoad, onBackPress, onUnload } from '@dcloudio/uni-app'
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import AppDock from '../../components/ui/AppDock.vue'
import SelectSheet from '../../components/ui/SelectSheet.vue'
import {
  getTrainingProfile,
  getProfileOptions,
  saveTrainingProfile,
  type ProfileOptions
} from '../../api/profile'
import { readProfile, writeProfile } from '../../utils/profile-form'
import { useUserStore } from '../../store/user'
const user = useUserStore(),
  options = ref<ProfileOptions | null>(null)
const form = reactive({
  goal: '',
  fitnessLevel: '',
  weeklyTrainingDays: null as number | null,
  equipment: [] as string[],
  legacyEquipment: [] as string[],
  limitationMode: '',
  limitationParts: [] as string[],
  limitationNote: ''
})
const loading = ref(true),
  saving = ref(false),
  failed = ref(false),
  error = ref(''),
  selector = ref(''),
  baseline = ref(''),
  asking = ref(false),
  presetApplied = ref(false)
let navigationApproved = false,
  disposed = false
const dirty = computed(() => !!baseline.value && JSON.stringify(form) !== baseline.value)
const levelLabel = computed(
  () =>
    options.value?.levels.find((level) => level.value === form.fitnessLevel)?.label ||
    form.fitnessLevel ||
    '请选择等级'
)
const limitationChoices = computed(() => [
  ...new Set([...(options.value?.limitationParts || []), ...form.limitationParts])
])
const sheetTitle = computed(
  () => ({ goal: '训练目标', level: '训练等级', days: '每周训练天数' })[selector.value] || ''
)
const sheetValue = computed(() =>
  selector.value === 'goal'
    ? form.goal
    : selector.value === 'level'
      ? form.fitnessLevel
      : String(form.weeklyTrainingDays || '')
)
const sheetOptions = computed(() =>
  !options.value
    ? []
    : selector.value === 'goal'
      ? options.value.goals.map((value) => ({ value, label: value }))
      : selector.value === 'level'
        ? options.value.levels
        : options.value.weeklyDays.map((day) => ({ value: String(day), label: `${day} 天` }))
)
function choose(value: string) {
  if (saving.value) return
  if (selector.value === 'goal') form.goal = value
  else if (selector.value === 'level') form.fitnessLevel = value
  else form.weeklyTrainingDays = Number(value)
  selector.value = ''
}
function toggle(items: string[], item: string) {
  if (saving.value) return
  const index = items.indexOf(item)
  if (index < 0) items.push(item)
  else items.splice(index, 1)
}
function confirm(title: string, content: string, confirmText: string) {
  return new Promise<boolean>((resolve) =>
    uni.showModal({
      title,
      content,
      confirmText,
      success: (result) => resolve(result.confirm),
      fail: () => resolve(false)
    })
  )
}
async function applyPreset(preset: { label: string; items: string[] }) {
  if (saving.value || asking.value) return
  asking.value = true
  const ok = await confirm(
    `使用${preset.label}？`,
    `将替换当前勾选为：${preset.items.join('、')}。应用后请核对，旧资料会保留。`,
    '确认应用'
  )
  asking.value = false
  if (ok) {
    form.equipment = [...preset.items]
    presetApplied.value = true
  }
}
async function removeLegacy(item: string) {
  if (saving.value || asking.value) return
  asking.value = true
  const ok = await confirm('移除旧器械资料？', `仅在确认不再使用时移除“${item}”。`, '移除')
  asking.value = false
  if (ok) form.legacyEquipment = form.legacyEquipment.filter((value) => value !== item)
}
async function setLimitation(mode: string) {
  if (saving.value || asking.value || mode === form.limitationMode) return
  if (mode === 'NONE' && (form.limitationParts.length || form.limitationNote.trim())) {
    asking.value = true
    const ok = await confirm(
      '清除已有关注信息？',
      '选择无特殊限制后，已有部位和说明会在保存时清除。',
      '确认清除'
    )
    asking.value = false
    if (!ok) return
    form.limitationParts = []
    form.limitationNote = ''
  }
  form.limitationMode = mode
}
function goBack() {
  navigationApproved = true
  uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/mine/index' }) })
}
async function back() {
  if (saving.value || asking.value) return
  if (selector.value) {
    selector.value = ''
    return
  }
  if (!dirty.value) {
    goBack()
    return
  }
  asking.value = true
  const ok = await confirm('档案还未保存', '返回会放弃本次修改，是否继续？', '放弃修改')
  asking.value = false
  if (ok) goBack()
}
async function load() {
  loading.value = true
  error.value = ''
  failed.value = false
  try {
    const [profile, choices] = await Promise.all([getTrainingProfile(), getProfileOptions()])
    if (disposed) return
    options.value = choices
    Object.assign(form, readProfile(profile, choices))
    baseline.value = JSON.stringify(form)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '档案读取失败'
    failed.value = true
  } finally {
    loading.value = false
  }
}
async function save() {
  if (loading.value || saving.value || failed.value || asking.value || !options.value) return
  let payload
  try {
    payload = writeProfile(form, options.value)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '请检查档案'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const result = await saveTrainingProfile(payload)
    baseline.value = JSON.stringify(form)
    if (user.profile) user.setProfile({ ...user.profile, goal: result.goal })
    uni.showToast({ title: '档案已保存' })
    goBack()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败，请重试'
  } finally {
    saving.value = false
  }
}
onLoad(() => {
  if (!user.profile) {
    uni.redirectTo({ url: '/pages/login/login' })
    return
  }
  void load()
})
onBackPress(() => {
  if (navigationApproved) return false
  if (selector.value) {
    selector.value = ''
    return true
  }
  if (saving.value || asking.value) return true
  if (dirty.value) {
    void back()
    return true
  }
  return false
})
// #ifdef H5
function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value && !navigationApproved) {
    event.preventDefault()
    event.returnValue = ''
  }
}
window.addEventListener('beforeunload', beforeUnload)
// #endif
onUnload(() => {
  disposed = true
  // #ifdef H5
  window.removeEventListener('beforeunload', beforeUnload)
  // #endif
})
</script>
<style scoped>
.profile-section {
  margin-top: 16px;
  padding: 22px 18px;
}
.field-label {
  display: block;
  font-size: 14px;
  font-weight: 600;
  margin: 20px 0 10px;
}
.profile-select {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 52px;
  margin: 0;
  padding: 12px 16px;
  border: 1px solid var(--color-edge);
  border-radius: 14px;
  background: var(--color-field);
  color: var(--color-text);
  font-size: 16px;
  line-height: 1.5;
  text-align: left;
}
.select-chevron {
  flex: none;
  width: 8px;
  height: 8px;
  margin: -4px 3px 0 12px;
  border: solid var(--color-muted);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.form-note {
  display: block;
  color: var(--color-muted);
  font-size: 13px;
  line-height: 1.7;
  margin-top: 10px;
}
.group-label {
  display: block;
  color: var(--color-muted);
  font-size: 13px;
  margin: 22px 0 8px;
}
.equipment-presets,
.choice-list {
  display: flex;
  flex-wrap: wrap;
  margin: 8px -4px -4px;
}
.equipment-presets {
  margin-top: 16px;
}
.preset-button {
  flex: 1;
  min-width: 120px;
  margin: 4px;
  padding: 8px;
  font-size: 12px;
  color: var(--color-accent);
}
.choice-chip {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  max-width: calc(100% - 8px);
  margin: 4px;
  padding: 10px 14px;
  border: 1px solid var(--color-edge);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--color-text);
  font-size: 14px;
  line-height: 1.5;
  overflow-wrap: break-word;
}
.choice-chip.is-selected {
  color: var(--color-accent);
  border-color: var(--color-accent-edge);
  background: var(--color-accent-wash);
}
.choice-chip.is-selected::before {
  content: '';
  width: 6px;
  height: 10px;
  flex: none;
  margin: -3px 9px 0 0;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.limitation-modes {
  margin-top: 16px;
}
.profile-textarea {
  box-sizing: border-box;
  width: 100%;
  height: 120px;
  padding: 12px;
  font-size: 16px;
  line-height: 1.6;
}
.profile-error {
  display: block;
  margin: 20px 2px 0;
  color: #f2c3b4;
  font-size: 14px;
}
.retry-profile {
  margin-top: 16px;
  width: 100%;
}
.legacy-equipment {
  padding-top: 4px;
}
.profile-page button[disabled] {
  color: #777783;
}
</style>
