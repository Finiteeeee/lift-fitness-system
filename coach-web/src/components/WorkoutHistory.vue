<template>
  <section class="panel section-gap workout-history">
    <div class="section-heading">
      <div>
        <h2>已完成训练</h2>
      </div>
      <el-button :loading="loading" @click="load(1)">刷新训练</el-button>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" class="history-error" />
    <el-table
      :data="items"
      v-loading="loading"
      empty-text="暂无已完成训练；未完成场次和未关联旧记录不计入"
      @row-click="open"
    >
      <el-table-column label="完成时间" min-width="160"
        ><template #default="{ row }">{{ time(row.completedAt) }}</template></el-table-column
      >
      <el-table-column prop="planName" label="训练计划" min-width="200" />
      <el-table-column label="完成情况" min-width="150"
        ><template #default="{ row }">{{
          row.completedSets == null
            ? '旧版汇总'
            : `${row.completionType === 'PARTIAL' ? '提前结束' : '全部完成'} · ${row.completedSets}/${row.plannedSets}组`
        }}</template></el-table-column
      >
      <el-table-column prop="actionCount" label="动作数" width="90" />
      <el-table-column label="容量 kg" min-width="130"
        ><template #default="{ row }">{{ volume(row.totalVolume) }}</template></el-table-column
      >
      <el-table-column label="操作" width="100"
        ><template #default="{ row }"
          ><el-button text type="primary" @click.stop="open(row)">查看训练</el-button></template
        ></el-table-column
      >
    </el-table>
    <div class="history-pagination">
      <span>共 {{ total }} 场</span
      ><el-pagination
        small
        layout="prev, pager, next"
        :total="total"
        :page-size="10"
        :current-page="page"
        :disabled="loading"
        @current-change="load"
      />
    </div>
  </section>
  <el-drawer v-model="visible" title="训练详情" size="min(680px, 100%)" @closed="closeDetail">
    <div v-loading="detailLoading" class="workout-drawer">
      <el-alert v-if="detailError" :title="detailError" type="error" :closable="false" />
      <el-button
        v-if="detailError && selectedId"
        class="section-gap"
        @click="loadDetail(selectedId)"
        >重试详情</el-button
      >
      <template v-if="detail">
        <h2 class="workout-title">{{ detail.session.planName }}</h2>
        <p class="muted">
          {{ time(detail.session.completedAt) }}
          {{ detail.session.completionType === 'PARTIAL' ? '提前结束' : '完成'
          }}<span v-if="detail.session.completedSets != null">
            · 完成 {{ detail.session.completedSets }}/{{ detail.session.plannedSets }}组</span
          >
        </p>
        <div class="workout-summary">
          <div>
            <strong>{{ detail.session.actionCount }}</strong
            ><span>完成动作</span>
          </div>
          <div>
            <strong>{{ volume(detail.session.totalVolume) }}</strong
            ><span>容量 kg</span>
          </div>
        </div>
        <p v-if="!detail.session.snapshotAvailable" class="muted small">
          这次训练未保存名称快照，名称按当前资料显示，无法还原当时的计划组次。
        </p>
        <article
          v-for="(record, index) in detail.records"
          :key="record.actionId"
          class="workout-record"
        >
          <h3>{{ index + 1 }}. {{ record.actionName }}</h3>
          <p class="muted small">
            {{ record.targetMuscle || '未标注肌群' }} / {{ record.equipment || '自重' }}
          </p>
          <div v-if="record.setRecords?.length">
            <p v-for="set in record.setRecords" :key="set.clientSetId" class="actual-prescription">
              第{{ set.setNumber }}组 ·
              {{
                set.recordMode === 'DURATION'
                  ? set.durationSeconds + '秒'
                  : set.recordMode === 'REPS_ONLY'
                    ? '自重 × ' + set.reps + '次'
                    : set.weight + 'kg × ' + set.reps + '次'
              }}
            </p>
          </div>
          <p v-else class="actual-prescription">
            {{ volume(record.weight) }} kg · {{ record.sets }} 组 × {{ record.reps }} 次
          </p>
          <p v-if="record.plannedSets !== null && record.plannedReps !== null" class="muted small">
            开始时计划：{{ record.plannedSets }} 组 × {{ record.plannedReps }}
            {{ record.setRecords?.[0]?.recordMode === 'DURATION' ? '秒' : '次' }}
          </p>
          <p class="muted small">动作容量：{{ volume(record.volume) }} kg</p>
        </article>
        <p class="muted small">
          开始于 {{ time(detail.session.startedAt) }}<br />容量＝重量 × 次数 ×
          组数；自重按填写的负重计，未推算有效运动时长。
        </p>
      </template>
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from 'vue'
import {
  getMemberWorkouts,
  getMemberWorkout,
  type WorkoutHistoryItem,
  type WorkoutDetail
} from '../api/workout'
const props = defineProps<{ memberId: number }>()
const items = ref<WorkoutHistoryItem[]>([]),
  total = ref(0),
  page = ref(1),
  loading = ref(false),
  error = ref(''),
  visible = ref(false),
  detail = ref<WorkoutDetail | null>(null),
  detailLoading = ref(false),
  detailError = ref(''),
  selectedId = ref(0)
let listRequest = 0,
  detailRequest = 0
const time = (value: string) => value.replace('T', ' ').slice(0, 16)
const volume = (value: number) =>
  Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })
async function load(next = 1) {
  const request = ++listRequest,
    member = props.memberId
  loading.value = true
  error.value = ''
  try {
    const value = await getMemberWorkouts(member, next)
    if (request !== listRequest || props.memberId !== member) return
    items.value = value.items
    total.value = value.total
    page.value = value.page
  } catch (e) {
    if (request === listRequest)
      error.value = e instanceof Error ? e.message : '训练历史读取失败，请刷新重试'
  } finally {
    if (request === listRequest) loading.value = false
  }
}
function closeDetail() {
  detailRequest++
  detail.value = null
  detailError.value = ''
  detailLoading.value = false
  selectedId.value = 0
}
function open(item: WorkoutHistoryItem) {
  visible.value = true
  void loadDetail(item.id)
}
async function loadDetail(sessionId: number) {
  const request = ++detailRequest,
    member = props.memberId
  selectedId.value = sessionId
  detail.value = null
  detailLoading.value = true
  detailError.value = ''
  try {
    const value = await getMemberWorkout(member, sessionId)
    if (request === detailRequest && member === props.memberId) detail.value = value
  } catch (e) {
    if (request === detailRequest)
      detailError.value = e instanceof Error ? e.message : '训练详情读取失败'
  } finally {
    if (request === detailRequest) detailLoading.value = false
  }
}
watch(
  () => props.memberId,
  () => {
    visible.value = false
    closeDetail()
    items.value = []
    total.value = 0
    page.value = 1
    void load()
  },
  { immediate: true }
)
onBeforeUnmount(() => {
  listRequest++
  detailRequest++
})
</script>
<style scoped>
.history-error {
  margin-bottom: 16px;
}
.history-pagination {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  margin-top: 18px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.workout-title {
  overflow-wrap: anywhere;
}
.workout-summary {
  display: flex;
  margin: 24px 0;
  padding: 20px 0;
  border-top: 1px solid var(--el-border-color);
  border-bottom: 1px solid var(--el-border-color);
}
.workout-summary > div {
  flex: 1;
  min-width: 0;
}
.workout-summary strong {
  display: block;
  font-size: 28px;
  color: var(--el-color-primary);
  font-variant-numeric: tabular-nums;
}
.workout-summary span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.workout-record {
  padding: 20px 0;
  border-bottom: 1px solid var(--el-border-color);
}
.workout-record h3 {
  margin: 0 0 8px;
  overflow-wrap: anywhere;
}
.actual-prescription {
  font-size: 18px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
