<template>
  <AppPage class="workout-page" with-action>
    <view class="workout-tools">
      <AppBackButton class="back-draft" label="暂存返回" :disabled="busy" inline @click="leave" />
      <button
        class="secondary-button discard-button"
        :disabled="busy || loading || !sessionId"
        :aria-disabled="busy || loading || !sessionId"
        @click="discard"
      >
        放弃本次训练
      </button>
    </view>
    <view class="page-header"
      ><text class="page-title">{{ planName || '今日训练' }}</text
      ><text class="page-subtitle">每一组单独记录，完成多少就保存多少。</text></view
    >
    <AppCard v-if="loadError" class="message-card" @click="load"
      >{{ loadError }}，点击重试<button class="secondary-button" @click.stop="reloadCloud">
        重新读取云端（本机草稿另存备份）
      </button></AppCard
    >
    <template v-else-if="!loading">
      <RestTimer :page-visible="pageVisible" />
      <AppCard class="progress-card">
        <view class="progress-summary">
          <view
            class="action-ring"
            :style="{
              background:
                'conic-gradient(var(--color-accent) ' +
                (doneActions / Math.max(1, entries.length)) * 360 +
                'deg, rgba(255,255,255,0.1) 0deg)'
            }"
            role="img"
            :aria-label="'已完成 ' + doneActions + ' / ' + entries.length + ' 个动作'"
          >
            <view class="action-ring__inner"
              >{{ doneActions }}<text>/{{ entries.length }}</text></view
            >
          </view>
          <text class="action-summary">{{
            doneActions === entries.length
              ? '本次动作已全部完成'
              : '已完成 ' + doneActions + ' 个动作'
          }}</text>
        </view>
        <view class="progress-heading"
          ><text>本次训练进度</text
          ><text class="progress-count">{{ doneCount }} / {{ targetCount }} 组</text></view
        >
        <view
          class="progress-track"
          role="progressbar"
          :aria-valuenow="doneCount"
          :aria-valuemax="targetCount"
          aria-label="已完成组数"
          ><view
            class="progress-fill"
            :style="{
              transform: 'scaleX(' + Math.min(1, doneCount / Math.max(1, targetCount)) + ')'
            }"
        /></view>
        <text class="progress-note">勾选代表实际完成；未完成的组不会计入训练成绩。</text>
      </AppCard>
      <AppCard v-if="conflict" class="conflict-card"
        ><text>{{ conflict }}</text
        ><button class="secondary-button" @click="reloadCloud">重新读取云端</button></AppCard
      >
      <view
        class="workout-entry-options"
        v-if="entries.some((action) => action.recordMode !== 'DURATION')"
      >
        <button class="manual-entry-toggle" :disabled="busy" @click="manualEntry = !manualEntry">
          {{ manualEntry ? '使用滚轮' : '手动输入' }}
        </button>
      </view>
      <view class="action-list">
        <AppCard
          v-for="(action, index) in entries"
          :key="action.actionId"
          class="action-card"
          :class="{ 'action-card--done': actionIsDone(action) }"
        >
          <view class="action-top"
            ><text class="action-number">动作 {{ index + 1 }}</text
            ><text class="mode-label">{{ modeLabel(action.recordMode) }}</text></view
          >
          <text class="action-name">{{ action.actionName }}</text
          ><text class="action-meta">{{ action.targetMuscle }} · {{ action.equipment }}</text>
          <text class="last-record">{{ lastText(action.actionId) }}</text>
          <text class="action-progress" :class="{ 'action-progress--done': actionIsDone(action) }">
            {{ actionIsDone(action) ? '已完成 · ' : '' }}{{ completedSets(action) }} /
            {{ actionTarget(action) }} 组
          </text>
          <view
            v-for="(set, setIndex) in action.rows"
            :key="set.clientSetId"
            class="set-card"
            :class="{ 'is-done': set.completed }"
          >
            <view class="set-heading"
              ><text class="set-number">第 {{ setIndex + 1 }} 组</text
              ><view class="set-tools"
                ><button
                  v-if="setIndex > 0"
                  class="copy-set"
                  :disabled="busy"
                  :aria-disabled="busy"
                  @click="copyPrevious(action, setIndex)"
                >
                  沿用上一组</button
                ><button
                  class="remove-set"
                  :disabled="busy || action.rows.length === 1"
                  :aria-disabled="busy || action.rows.length === 1"
                  @click="removeSet(action, setIndex)"
                >
                  删除
                </button></view
              ></view
            >
            <view class="set-input-row input-row">
              <view v-if="action.recordMode === 'WEIGHT_REPS'" class="input-field"
                ><text class="input-label">{{ weightLabel(action.equipment) }}</text>
                <button
                  v-if="!manualEntry"
                  class="wheel-trigger weight-wheel app-input"
                  aria-label="滚轮选择重量"
                  :disabled="busy"
                  @click="openWheel(set, 'weight', action.equipment)"
                >
                  {{ set.weight || '选择' }}
                </button>
                <input
                  v-show="manualEntry"
                  v-model="set.weight"
                  class="workout-input app-input"
                  type="digit"
                  placeholder="0"
                  :disabled="busy"
                  :aria-disabled="busy"
                  @input="set.completed = false"
              /></view>
              <view v-if="action.recordMode !== 'DURATION'" class="input-field"
                ><text class="input-label">次数</text>
                <button
                  v-if="!manualEntry"
                  class="wheel-trigger reps-wheel app-input"
                  aria-label="滚轮选择次数"
                  :disabled="busy"
                  @click="openWheel(set, 'reps')"
                >
                  {{ set.reps || '选择' }}
                </button>
                <input
                  v-show="manualEntry"
                  v-model="set.reps"
                  class="workout-input app-input"
                  type="number"
                  placeholder="次数"
                  :disabled="busy"
                  :aria-disabled="busy"
                  @input="set.completed = false"
              /></view>
              <view v-else class="input-field"
                ><text class="input-label">时长 秒</text
                ><input
                  v-model="set.durationSeconds"
                  class="workout-input app-input"
                  type="number"
                  placeholder="秒数"
                  :disabled="busy"
                  :aria-disabled="busy"
                  @input="set.completed = false"
              /></view>
              <button
                class="set-complete"
                :class="{ 'is-done': set.completed }"
                role="checkbox"
                :aria-checked="set.completed"
                :disabled="busy"
                :aria-disabled="busy"
                @click="toggleSet(set)"
              >
                {{ set.completed ? '已完成' : '完成本组' }}
              </button>
            </view>
          </view>
          <view class="action-controls"
            ><button
              class="secondary-button add-set"
              :disabled="busy || action.rows.length >= 99"
              :aria-disabled="busy || action.rows.length >= 99"
              @click="addSet(action)"
            >
              ＋ 添加一组</button
            ><button
              class="action-complete secondary-button"
              :class="{ 'is-done': action.rows.every((row) => row.completed) }"
              :disabled="busy"
              :aria-disabled="busy"
              role="checkbox"
              :aria-checked="action.rows.every((row) => row.completed)"
              @click="completeAction(action)"
            >
              {{ action.rows.every((row) => row.completed) ? '取消动作完成' : '动作完成' }}
            </button></view
          >
        </AppCard>
      </view>
    </template>
    <AppCard v-else class="message-card">正在恢复训练记录…</AppCard>
    <AppDock v-if="!loadError && !loading"
      ><view
        class="sync-status"
        :class="{ 'sync-status--saved': saved }"
        role="status"
        aria-live="polite"
        ><view v-if="saved" class="request-check" />{{
          saved
            ? '训练已保存 · 完成 ' + doneCount + ' / ' + targetCount + ' 组'
            : syncing
              ? '正在同步草稿…'
              : syncError || (dirty ? '已保存在本机，等待同步' : '草稿已同步')
        }}</view
      ><view v-if="saved" class="workout-dock-actions">
        <button class="secondary-button" @click="home">返回训练</button>
        <button class="primary-button" @click="showHistory">查看训练历史</button>
      </view>
      <view v-else class="workout-dock-actions"
        ><button
          class="draft-button secondary-button"
          :disabled="busy || !!conflict"
          :aria-disabled="busy || !!conflict"
          @click="leave"
        >
          暂存并退出</button
        ><button
          class="complete-button primary-button"
          :disabled="busy || !!conflict || !doneCount"
          :aria-disabled="busy || !!conflict || !doneCount"
          :aria-busy="ending"
          @click="finish"
        >
          <view v-if="ending" class="request-spinner" />{{ ending ? '正在保存…' : '结束并保存' }}
        </button></view
      ></AppDock
    >
    <view v-if="wheelOpen && wheel" class="wot-theme-dark lift-workout-picker">
      <view class="wheel-backdrop" aria-hidden="true" @click="closeWheel" @touchmove.stop.prevent />
      <view
        class="workout-wheel-popup"
        role="dialog"
        aria-modal="true"
        :aria-label="wheel.field === 'weight' ? '选择重量' : '选择次数'"
        @keydown.esc.stop="closeWheel"
      >
        <view class="workout-wheel-toolbar">
          <button class="wheel-cancel" @click="closeWheel">取消</button>
          <text>{{ wheel.title }}</text>
          <button class="wheel-confirm" :disabled="wheelMoving" @click="confirmWheel">确认</button>
        </view>
        <view v-if="wheel.barbell" class="wheel-barbell-total">
          <text>空杆 {{ wheel.value[0] }} kg</text>
          <text>每侧 {{ wheel.value[1] }} kg</text>
          <text class="wheel-total">总重 {{ barbellTotal(wheel.value) }} kg</text>
        </view>
        <view class="workout-wheel-columns"
          ><wd-picker-view
            :model-value="wheel.initial"
            :columns="wheel.columns"
            @update:model-value="wheel.value = $event"
            @pickstart="wheelMoving = true"
            @pickend="wheelMoving = false"
        /></view>
      </view>
    </view>
  </AppPage>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onLoad, onShow, onHide, onUnload, onBackPress } from '@dcloudio/uni-app'
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import AppDock from '../../components/ui/AppDock.vue'
import RestTimer from '../../components/RestTimer.vue'
import { useUserStore } from '../../store/user'
import {
  startWorkout,
  getWorkoutState,
  getLastSets,
  saveWorkout,
  cancelWorkout,
  type WorkoutSet,
  type WorkoutSave
} from '../../api/workout'
import { getLastRecord, type LastTrainingRecord } from '../../api/record'
import type { PlanActionDetail } from '../../api/plan'
interface EditSet {
  clientSetId: string
  actionId: number
  setNumber: number
  recordMode: WorkoutSet['recordMode']
  weight: string
  reps: string
  durationSeconds: string
  completed: boolean
}
interface Entry extends PlanActionDetail {
  recordMode: WorkoutSet['recordMode']
  rows: EditSet[]
}
const ownerId = ref(0)
const user = useUserStore(),
  planId = ref(0),
  sessionId = ref(0),
  version = ref(0),
  planName = ref(''),
  entries = ref<Entry[]>([])
const loading = ref(true),
  loadError = ref(''),
  syncing = ref(false),
  ending = ref(false),
  leaving = ref(false),
  saved = ref(false),
  dirty = ref(false),
  conflict = ref(''),
  syncError = ref(''),
  pageVisible = ref(true)
const lastSets = ref<Record<number, WorkoutSet[]>>({}),
  lastSummary = ref<Record<number, LastTrainingRecord | null>>({})
const busy = computed(() => ending.value || leaving.value || saved.value)
type WheelField = 'weight' | 'reps'
const manualEntry = ref(false)
const wheelOpen = ref(false)
const wheelMoving = ref(false)
const wheel = ref<{
  field: WheelField
  title: string
  barbell?: boolean
  initial: string | string[]
  value: string | string[]
  columns: string[] | string[][]
} | null>(null)
let wheelRow: EditSet | null = null
const wheelWeights = Array.from({ length: 301 }, (_, kg) => String(kg))
const wheelDecimals = ['.0', '.5']
const wheelReps = Array.from({ length: 100 }, (_, index) => String(index + 1))
const barWeights = ['15', '20']
const sidePlateWeights = Array.from({ length: 113 }, (_, index) => index * 1.25)
const dumbbellWeights = [
  ...new Set([
    ...Array.from({ length: 10 }, (_, index) => index + 1),
    ...Array.from({ length: 11 }, (_, index) => 12 + index * 2),
    ...Array.from({ length: 20 }, (_, index) => (index + 1) * 2.5)
  ])
].sort((a, b) => a - b)

function weightLabel(equipment: string) {
  if (equipment === '杠铃') return '总重 kg'
  if (equipment === '哑铃') return '单只 kg'
  return '重量 kg'
}

function barbellTotal(value: string | string[]) {
  return Number(value[0]) + 2 * Number(value[1])
}

function weightWheel(set: EditSet, equipment: string) {
  const parsed = /^\d+(\.\d{1,2})?$/.test(set.weight) ? Number(set.weight) : NaN
  const current = parsed <= 99999.99 ? parsed : null
  if (equipment === '杠铃') {
    const bar = current !== null && current >= 15 && current < 20 ? 15 : 20
    const side = current !== null ? Math.max(0, (Math.round(current * 100) - bar * 100) / 200) : 0
    const plates = [...new Set([...sidePlateWeights, side])].sort((a, b) => a - b).map(String)
    const initial = [String(bar), String(side)]
    return { title: '杠铃总重', barbell: true, initial, columns: [barWeights, plates] }
  }
  if (equipment === '哑铃') {
    const each = current ?? dumbbellWeights[0]
    const columns = [...new Set([...dumbbellWeights, each])].sort((a, b) => a - b).map(String)
    return { title: '单只哑铃 · kg', initial: String(each), columns }
  }
  const [whole, fraction] = Math.min(99999.5, Math.round((current ?? 0) * 2) / 2)
    .toFixed(1)
    .split('.')
  const weights = Number(whole) > 300 ? [...wheelWeights, whole] : wheelWeights
  return { title: '重量 · kg', initial: [whole, '.' + fraction], columns: [weights, wheelDecimals] }
}

function openWheel(set: EditSet, field: WheelField, equipment = '') {
  if (busy.value || wheelOpen.value) return
  wheelRow = set
  if (field === 'weight') {
    const choice = weightWheel(set, equipment)
    wheel.value = { field, ...choice, value: choice.initial }
  } else {
    const current = Number(set.reps)
    const reps = Number.isInteger(current) && current >= 1 && current <= 999 ? String(current) : '1'
    wheel.value = {
      field,
      title: '次数',
      initial: reps,
      value: reps,
      columns: Number(reps) > 100 ? [...wheelReps, reps] : wheelReps
    }
  }
  wheelMoving.value = false
  wheelOpen.value = true
}

function closeWheel() {
  wheelOpen.value = false
  wheelRow = null
}

function confirmWheel() {
  const set = wheelRow
  if (!set || !wheel.value || busy.value || wheelMoving.value) return
  const { field, value, barbell } = wheel.value
  const selected = barbell
    ? String(Number(barbellTotal(value).toFixed(2)))
    : Array.isArray(value)
      ? String(Number(value.join('')))
      : value
  if (field === 'weight' && Number(selected) > 99999.99) {
    notify('所选重量超出记录范围')
    return
  }
  closeWheel()
  if (
    set[field] === selected ||
    (set[field] &&
      Number(set[field]) === Number(selected) &&
      (field !== 'weight' || /^\d+(\.\d{1,2})?$/.test(set[field])))
  )
    return
  set[field] = selected
  set.completed = false
}
const completedSets = (action: (typeof entries.value)[number]) =>
  action.rows.filter((set) => set.completed).length
const actionTarget = (action: (typeof entries.value)[number]) =>
  Math.max(action.sets, action.rows.length)
const actionIsDone = (action: (typeof entries.value)[number]) =>
  completedSets(action) === actionTarget(action)
const doneCount = computed(() => entries.value.reduce((n, a) => n + completedSets(a), 0))
const doneActions = computed(() => entries.value.filter(actionIsDone).length)
const targetCount = computed(() => entries.value.reduce((n, a) => n + actionTarget(a), 0))
const key = () => `lift.workout.draft.${ownerId.value}.${planId.value}`
const newId = () => `set_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
let pending: WorkoutSave | null = null,
  lastSaved = '',
  chain: Promise<unknown> = Promise.resolve(),
  autoTimer: ReturnType<typeof setTimeout> | undefined,
  disposed = false,
  navigationApproved = false
const modeLabel = (mode: string) =>
  mode === 'DURATION' ? '计时' : mode === 'REPS_ONLY' ? '自重次数' : '逐组负重'
const toEdit = (row: WorkoutSet): EditSet => ({
  ...row,
  weight: row.weight == null ? '' : String(row.weight),
  reps: row.reps == null ? '' : String(row.reps),
  durationSeconds: row.durationSeconds == null ? '' : String(row.durationSeconds)
})
const number = (value: string) => (value.trim() === '' ? null : Number(value))
function payload(): WorkoutSet[] {
  return entries.value.flatMap((a) =>
    a.rows.map((s, i) => ({
      clientSetId: s.clientSetId,
      actionId: a.actionId,
      setNumber: i + 1,
      recordMode: a.recordMode,
      weight: a.recordMode === 'WEIGHT_REPS' ? number(s.weight) : null,
      reps: a.recordMode === 'DURATION' ? null : number(s.reps),
      durationSeconds: a.recordMode === 'DURATION' ? number(s.durationSeconds) : null,
      completed: s.completed
    }))
  )
}
function persist() {
  if (!sessionId.value || saved.value) return
  uni.setStorageSync(key(), {
    sessionId: sessionId.value,
    version: version.value,
    rows: payload(),
    pending,
    changedAt: Date.now()
  })
}
function validate(set: EditSet) {
  const weight = number(set.weight),
    reps = number(set.reps),
    duration = number(set.durationSeconds)
  if (set.recordMode === 'DURATION')
    return duration !== null && Number.isInteger(duration) && duration >= 1 && duration <= 86400
  return (
    reps !== null &&
    Number.isInteger(reps) &&
    reps >= 1 &&
    reps <= 999 &&
    (set.recordMode !== 'WEIGHT_REPS' ||
      (weight !== null &&
        Number.isFinite(weight) &&
        weight >= 0 &&
        weight <= 99999.99 &&
        /^\d+(\.\d{1,2})?$/.test(set.weight)))
  )
}
function notify(text: string) {
  uni.showToast({ title: text, icon: 'none' })
}
function toggleSet(set: EditSet) {
  if (!set.completed && !validate(set)) {
    notify('请先填写本组实际重量、次数或秒数')
    return
  }
  set.completed = !set.completed
}
function completeAction(action: Entry) {
  if (action.rows.every((s) => s.completed)) {
    action.rows.forEach((s) => (s.completed = false))
    return
  }
  if (action.rows.some((s) => !validate(s))) {
    notify('请先填写每组实际数据，未练完可以只保存已完成部分')
    return
  }
  action.rows.forEach((s) => (s.completed = true))
}
function addSet(action: Entry) {
  if (action.rows.length >= 99) return
  action.rows.push({
    clientSetId: newId(),
    actionId: action.actionId,
    setNumber: action.rows.length + 1,
    recordMode: action.recordMode,
    weight: '',
    reps: action.recordMode === 'DURATION' ? '' : String(action.reps),
    durationSeconds: '',
    completed: false
  })
}
function copyPrevious(action: Entry, index: number) {
  const previous = action.rows[index - 1],
    current = action.rows[index]
  current.weight = previous.weight
  current.reps = previous.reps
  current.durationSeconds = previous.durationSeconds
  current.completed = false
}
async function confirm(title: string, content: string, confirmText = '确认') {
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
async function removeSet(action: Entry, index: number) {
  if (action.rows.length <= 1) return
  if (
    action.rows[index].completed &&
    !(await confirm('删除已完成组？', '这组数据将从本次草稿移除。'))
  )
    return
  action.rows.splice(index, 1)
}
function lastText(id: number) {
  const rows = lastSets.value[id]
  if (rows?.length) {
    const s = rows[0]
    return s.recordMode === 'DURATION'
      ? `上次第1组：${s.durationSeconds}秒`
      : `上次第1组：${s.recordMode === 'WEIGHT_REPS' ? s.weight + 'kg × ' : ''}${s.reps}次 · 共${rows.length}组`
  }
  const old = lastSummary.value[id]
  return old ? `上次汇总：${old.weight}kg × ${old.reps}次（旧版记录）` : '上次：暂无记录'
}
function home() {
  navigationApproved = true
  const pages = getCurrentPages()
  if (pages.length > 1 && pages[pages.length - 2].route === 'pages/index/index')
    uni.navigateBack({ delta: 1, fail: () => uni.redirectTo({ url: '/pages/index/index' }) })
  else uni.redirectTo({ url: '/pages/index/index' })
}
function showHistory() {
  uni.navigateTo({ url: '/pages/history/index' })
}
async function load() {
  if (disposed || !planId.value || !user.profile?.id) return
  loading.value = true
  loadError.value = ''
  conflict.value = ''
  try {
    let local = uni.getStorageSync(key())
    if (local?.pending) {
      const ack = await saveWorkout(local.pending)
      local.version = ack.version
      local.pending = null
      if (ack.status === 'COMPLETED') {
        uni.removeStorageSync(key())
        notify('这次训练已保存')
        home()
        return
      }
    }
    const session = await startWorkout(
      planId.value,
      `workout_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    )
    const state = await getWorkoutState(session.id)
    if (state.session.status !== 'IN_PROGRESS') {
      notify('训练已结束')
      home()
      return
    }
    sessionId.value = session.id
    version.value = state.session.version
    planName.value = state.plan.planName
    pending = null
    const references = await Promise.allSettled(
      state.plan.actions.map(async (a) => ({
        id: a.actionId,
        sets: await getLastSets(a.actionId),
        summary: await getLastRecord(a.actionId)
      }))
    )
    references.forEach((r) => {
      if (r.status === 'fulfilled') {
        lastSets.value[r.value.id] = r.value.sets
        lastSummary.value[r.value.id] = r.value.summary
      }
    })
    let rows = state.sets
    if (local?.sessionId === session.id && local.rows) {
      if (local.version === version.value) rows = local.rows
      else {
        rows = local.rows
        version.value = local.version
        uni.setStorageSync(key() + '.conflict-backup', local)
        conflict.value = '本机草稿与云端版本不同。本机内容已保留，请确认后重新读取云端。'
      }
    }
    entries.value = state.plan.actions.map((a) => {
      const mode = a.recordMode || 'WEIGHT_REPS'
      const own = rows
        .filter((s) => s.actionId === a.actionId)
        .sort((x, y) => x.setNumber - y.setNumber)
      return {
        ...a,
        recordMode: mode,
        rows: own.length
          ? own.map(toEdit)
          : Array.from({ length: a.sets }, (_, i) => {
              const previous = lastSets.value[a.actionId]?.[i],
                old = lastSummary.value[a.actionId]
              return {
                clientSetId: newId(),
                actionId: a.actionId,
                setNumber: i + 1,
                recordMode: mode,
                weight: mode === 'WEIGHT_REPS' ? String(previous?.weight ?? old?.weight ?? '') : '',
                reps: mode === 'DURATION' ? '' : String(previous?.reps ?? a.reps),
                durationSeconds:
                  mode === 'DURATION' ? String(previous?.durationSeconds ?? a.reps ?? '') : '',
                completed: false
              }
            })
      }
    })
    lastSaved = JSON.stringify(state.sets)
    dirty.value = JSON.stringify(payload()) !== lastSaved
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : '训练读取失败'
  } finally {
    loading.value = false
  }
}
async function reloadCloud() {
  if (!(await confirm('重新读取云端？', '本机草稿将另存为备份，再显示云端内容。'))) return
  const local = uni.getStorageSync(key())
  if (local) uni.setStorageSync(key() + '.conflict-backup', local)
  uni.removeStorageSync(key())
  await load()
}
function queueSave(finish = false) {
  const operation = async () => {
    if (disposed || conflict.value) throw new Error(conflict.value || '页面已关闭')
    syncing.value = true
    try {
      if (pending) {
        const ack = await saveWorkout(pending)
        version.value = ack.version
        lastSaved = JSON.stringify(pending.sets)
        const ended = pending.finish
        pending = null
        if (ended) {
          saved.value = true
          uni.removeStorageSync(key())
          return ack
        }
      }
      const rows = payload()
      if (!finish && JSON.stringify(rows) === lastSaved) {
        dirty.value = false
        syncError.value = ''
        persist()
        return
      }
      pending = {
        sessionId: sessionId.value,
        version: version.value,
        requestId: newId(),
        finish,
        sets: rows
      }
      persist()
      const result = await saveWorkout(pending)
      version.value = result.version
      lastSaved = JSON.stringify(rows)
      pending = null
      dirty.value = JSON.stringify(payload()) !== lastSaved
      syncError.value = ''
      if (finish) {
        saved.value = true
        uni.removeStorageSync(key())
      } else persist()
      return result
    } catch (e) {
      const message = e instanceof Error ? e.message : '同步失败'
      syncError.value = message + '，本机草稿已保留'
      if (message.includes('其他页面') || message.includes('版本')) conflict.value = syncError.value
      persist()
      throw e
    } finally {
      syncing.value = false
    }
  }
  const result = chain.catch(() => {}).then(operation)
  chain = result.catch(() => {})
  return result
}
watch(
  entries,
  () => {
    if (loading.value || saved.value || disposed) return
    dirty.value = true
    persist()
    if (autoTimer) clearTimeout(autoTimer)
    if (!busy.value && !conflict.value)
      autoTimer = setTimeout(() => void queueSave().catch(() => {}), 700)
  },
  { deep: true }
)
async function leave() {
  if (busy.value) return
  if (!sessionId.value) {
    home()
    return
  }
  leaving.value = true
  if (autoTimer) clearTimeout(autoTimer)
  try {
    await queueSave()
    home()
  } catch (e) {
    if (await confirm('云端暂存未成功', '本机草稿已保留，是否先返回首页，稍后再同步？', '保留返回'))
      home()
  } finally {
    leaving.value = false
  }
}
async function finish() {
  if (busy.value || !doneCount.value) return
  uni.hideToast()
  ending.value = true
  if (autoTimer) clearTimeout(autoTimer)
  const complete = entries.value.every(actionIsDone)
  const ok = await confirm(
    complete ? '结束并保存？' : '提前结束并保存？',
    `已完成 ${doneCount.value}/${targetCount.value} 组。${complete ? '保存后可在训练历史查看。' : '只保存实际完成组，未完成部分不会记为完成。'}`,
    '保存训练'
  )
  if (!ok) {
    ending.value = false
    if (dirty.value) autoTimer = setTimeout(() => void queueSave().catch(() => {}), 700)
    return
  }
  try {
    await queueSave(true)
  } catch (e) {
    notify(e instanceof Error ? e.message : '保存失败，记录仍在本机')
  } finally {
    ending.value = false
  }
}
async function discard() {
  if (busy.value || !sessionId.value) return
  leaving.value = true
  if (autoTimer) clearTimeout(autoTimer)
  if (!(await confirm('放弃本次训练？', '本次逐组草稿将被清除，不计入训练历史。', '放弃训练'))) {
    leaving.value = false
    if (dirty.value) autoTimer = setTimeout(() => void queueSave().catch(() => {}), 700)
    return
  }
  try {
    await chain
    await cancelWorkout(sessionId.value, version.value)
    saved.value = true
    uni.removeStorageSync(key())
    home()
  } catch (e) {
    notify(e instanceof Error ? e.message : '放弃失败')
  } finally {
    leaving.value = false
  }
}
onLoad((query: Record<string, string | undefined>) => {
  if (!user.profile?.id) {
    uni.redirectTo({ url: '/pages/login/login' })
    return
  }
  ownerId.value = user.profile.id
  planId.value = Number(query.planId)
  if (!Number.isSafeInteger(planId.value) || planId.value <= 0) {
    loading.value = false
    loadError.value = '训练计划无效'
    return
  }
  void load()
})
onShow(() => (pageVisible.value = true))
onHide(() => {
  pageVisible.value = false
  persist()
})
onBackPress(() => {
  if (wheelOpen.value) {
    closeWheel()
    return true
  }
  if (navigationApproved || leaving.value || saved.value) return false
  void leave()
  return true
})
// #ifdef H5
function beforeUnload(event: BeforeUnloadEvent) {
  persist()
  if (dirty.value || pending) {
    event.preventDefault()
    event.returnValue = ''
  }
}
window.addEventListener('beforeunload', beforeUnload)
// #endif
onUnload(() => {
  persist()
  disposed = true
  if (autoTimer) clearTimeout(autoTimer)
  // #ifdef H5
  window.removeEventListener('beforeunload', beforeUnload)
  // #endif
})
</script>
<style scoped>
.workout-page {
  padding-bottom: calc(180px + var(--safe-area-bottom, 0px)) !important;
}
.workout-tools,
.set-heading,
.set-tools,
.action-top,
.action-controls,
.progress-heading,
.workout-dock-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.workout-tools {
  margin-bottom: 18px;
}
.workout-tools button {
  font-size: 12px;
}
.discard-button {
  color: #e8b3aa;
}
.progress-card {
  margin: 18px 0 24px;
  padding: 14px;
}
.progress-heading {
  font-size: 14px;
}
.progress-count,
.action-number {
  color: var(--color-accent);
  font-weight: 700;
}
.progress-track {
  height: 6px;
  margin-top: 14px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  background: var(--color-accent);
  transform-origin: left center;
  transition: transform var(--motion-fast);
}
.progress-summary {
  display: flex;
  align-items: center;
  margin-bottom: 16px;
}
.action-ring {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  padding: 4px;
  border-radius: 50%;
  background: var(--color-accent-wash);
}
.action-ring__inner {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: #19191f;
  font-size: 16px;
  font-weight: 700;
}
.action-ring__inner text {
  color: var(--color-muted);
  font-size: 11px;
  font-weight: 400;
}
.action-summary {
  margin-left: 12px;
  font-size: 14px;
}
.sync-status--saved {
  color: var(--color-accent);
}
.progress-note,
.mode-label,
.last-record {
  display: block;
  color: var(--color-muted);
  font-size: 12px;
}
.progress-note {
  margin-top: 10px;
}
.action-card {
  padding: 18px 14px;
}
.action-top {
  margin-bottom: 4px;
  font-size: 12px;
}
.action-name {
  display: block;
  font-size: 20px;
  margin: 4px 0;
  font-weight: 750;
  overflow-wrap: break-word;
}
.last-record {
  margin: 12px 0 16px;
}
.set-card {
  margin-top: 10px;
  padding: 10px;
  border: 1px solid var(--color-edge);
  border-radius: 14px;
  background: rgba(8, 8, 12, 0.35);
}
.set-card.is-done {
  border-color: var(--color-accent-edge);
}
.set-number {
  font-size: 12px;
  color: #d8d8df;
}
.set-tools button {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 0 0 10px;
  padding: 4px;
  min-height: 36px;
  background: transparent;
  font-size: 11px;
  color: var(--color-muted);
  line-height: 1.4;
}
.set-input-row {
  display: flex;
  align-items: flex-end;
  margin-top: 8px;
}
.input-field {
  min-width: 0;
  flex: 1;
}
.input-field + .input-field {
  margin-left: 8px;
}
.input-label {
  font-size: 11px;
  margin-bottom: 5px;
}
.workout-entry-options {
  display: flex;
  justify-content: flex-end;
}
.manual-entry-toggle,
.workout-wheel-toolbar button {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  margin: 0;
  padding: 0 12px;
  background: transparent;
  color: var(--color-accent);
  font-size: 13px;
}
.manual-entry-toggle::after,
.workout-wheel-toolbar button::after {
  border: 0;
}
.wheel-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 48px;
  padding: 0 8px;
  margin: 0;
  color: var(--color-text);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
}
.wheel-trigger::after {
  border: 0;
}
.workout-wheel-toolbar {
  display: flex;
  min-height: 54px;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px;
  color: var(--color-text);
}
.workout-wheel-columns {
  min-height: 217px;
}
.wheel-barbell-total {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 14px;
  padding: 6px 12px;
  color: var(--color-muted);
  font-size: 13px;
}
.wheel-total {
  color: var(--color-accent);
  font-weight: 700;
}
.wheel-backdrop {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background: rgba(0, 0, 0, 0.7);
}
.workout-wheel-toolbar .wheel-cancel {
  color: var(--color-muted);
}
.workout-input {
  height: 48px;
  padding: 0 10px;
  font-size: 18px;
  font-weight: 700;
}
.set-complete {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 70px;
  min-height: 48px;
  margin: 0 0 0 8px;
  padding: 0 4px;
  border: 1px solid var(--color-edge);
  border-radius: 12px;
  background: var(--color-surface);
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.4;
}
.set-complete.is-done,
.action-complete.is-done {
  color: var(--color-accent);
  background: var(--color-accent-wash);
}
.action-controls {
  margin-top: 16px;
}
.action-controls button {
  width: calc(50% - 4px);
  padding: 8px;
  font-size: 12px;
}
.conflict-card {
  padding: 18px;
  margin-bottom: 18px;
  color: #f2c3b4;
  font-size: 13px;
}
.conflict-card button {
  margin-top: 12px;
}
.sync-status {
  display: flex;
  align-items: center;
  padding: 8px 10px;
  font-size: 11px;
  color: #d0d0d7;
  background: #15151b;
  border-radius: 12px 12px 0 0;
  overflow-wrap: break-word;
}
.action-progress {
  display: block;
  margin: 0 0 12px;
  color: var(--color-muted);
  font-size: 13px;
}
.action-progress--done {
  color: var(--color-accent);
}
.action-card.action-card--done {
  border-color: var(--color-accent);
}
.action-card,
.set-card,
.action-complete {
  transition:
    border-color var(--motion-fast),
    background-color var(--motion-fast);
}
.workout-dock-actions {
  padding-top: 8px;
  background: var(--color-ground);
}
.workout-dock-actions button {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  width: 0;
  min-height: 52px;
  padding: 0 10px;
  font-size: 14px;
}
.workout-dock-actions button + button {
  margin-left: 8px;
}
.request-spinner {
  width: 16px;
  height: 16px;
  margin-right: 8px;
  border: 2px solid #657a00;
  border-top-color: #000;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
.request-check {
  width: 8px;
  height: 14px;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  margin: -4px 10px 0 0;
  animation: saved-check 0.18s ease-out;
}
@keyframes saved-check {
  from {
    opacity: 0;
    transform: rotate(45deg) scale(0.95);
  }
  to {
    opacity: 1;
    transform: rotate(45deg) scale(1);
  }
}
.complete-button[disabled] {
  background: #34363a;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .progress-fill {
    transition: none;
  }
  .request-spinner {
    animation: none;
  }
  .request-check {
    animation: none;
  }
  .action-card,
  .set-card,
  .action-complete {
    transition: none;
  }
}
.workout-page button[disabled] {
  background: #28282f;
  color: #777783;
}
</style>

<style>
.lift-workout-picker {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 50;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  --wot-dark-background2: #19191f;
  --wot-dark-background4: #2b2b32;
  --wot-dark-color: var(--color-text);
  --wot-picker-mask: linear-gradient(
    180deg,
    #19191f 0%,
    transparent 42%,
    transparent 58%,
    #19191f 100%
  );
}
.lift-workout-picker .workout-wheel-popup {
  position: relative;
  width: 100%;
  max-width: 480px;
  padding-bottom: env(safe-area-inset-bottom);
  border-radius: 16px 16px 0 0;
  background: var(--wot-dark-background2);
}
</style>
