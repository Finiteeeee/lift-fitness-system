<template>
  <section class="panel section-gap action-performance">
    <div class="section-heading">
      <div>
        <h2>动作成绩与进步</h2>
        <p>直接查看实际重量、次数与时长，结合动作质量调整计划。</p>
      </div>
      <el-button :loading="loading" @click="load">查看 / 刷新成绩</el-button>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <template v-if="loaded">
      <el-select v-if="options.length" v-model="index" :disabled="loading" @change="detail"
        ><el-option
          v-for="(o, i) in options"
          :key="o.actionId + '-' + o.mode"
          :value="i"
          :label="o.name + ' · ' + modeLabel(o.mode)"
      /></el-select>
      <p v-else>该会员尚无已保存的动作成绩。</p>
      <template v-if="data && !loading"
        ><p class="performance-current">本次：{{ resultText(data.latest, mode) }}</p>
        <p>上次：{{ resultText(data.previous, mode) }}</p>
        <p class="performance-comparison">{{ comparison(data.latest, data.previous, mode) }}</p>
        <p>
          历史{{
            mode === 'DURATION'
              ? '最长单组'
              : mode === 'REPS_ONLY'
                ? '最多次数单组'
                : '最高负重组（同重优先次数）'
          }}：{{ resultText(data.best, mode) }}
        </p>
        <p>每场取同一实际代表组；历史汇总单独比较。这里只展示已结束训练的完成组，包括提前结束。</p>
        <el-table :data="data.history" empty-text="暂无成绩"
          ><el-table-column label="完成时间" min-width="150"
            ><template #default="{ row }">{{
              row.completedAt.replace('T', ' ').slice(0, 16)
            }}</template></el-table-column
          ><el-table-column label="实际代表组" min-width="150"
            ><template #default="{ row }">{{ resultText(row, mode) }}</template></el-table-column
          ><el-table-column prop="completedSets" label="完成组数"
        /></el-table>
        <p>最近30次记录；历史最佳查询全部已保存场次。</p>
      </template></template
    >
  </section>
</template>
<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { request } from '../api/request'
import type { Performance, PerformanceOption } from '../../../src/types/performance'
import { modeLabel, resultText, comparison } from '../../../src/utils/performance'
const props = defineProps<{ memberId: number }>()
const options = ref<PerformanceOption[]>([]),
  index = ref(0),
  data = ref<Performance | null>(null),
  loading = ref(false),
  loaded = ref(false),
  error = ref('')
const mode = computed(() => options.value[index.value]?.mode || 'WEIGHT_REPS')
let generation = 0
async function detail() {
  const n = ++generation
  loading.value = true
  data.value = null
  error.value = ''
  const o = options.value[index.value]
  try {
    if (o) {
      const v = await request<Performance>(
        `/api/coach/member/${props.memberId}/performance/${o.actionId}?mode=${o.mode}`
      )
      if (n === generation) data.value = v
    }
  } catch (e) {
    if (n === generation) error.value = e instanceof Error ? e.message : '读取失败'
  } finally {
    if (n === generation) loading.value = false
  }
}
async function load() {
  const n = ++generation
  loading.value = true
  error.value = ''
  data.value = null
  try {
    const v = await request<PerformanceOption[]>(`/api/coach/member/${props.memberId}/performance`)
    if (n !== generation) return
    options.value = v
    index.value = 0
    loaded.value = true
    await detail()
  } catch (e) {
    if (n === generation) {
      loaded.value = false
      error.value = e instanceof Error ? e.message : '读取失败'
    }
  } finally {
    if (n === generation) loading.value = false
  }
}
watch(
  () => props.memberId,
  () => {
    generation++
    data.value = null
    options.value = []
    loaded.value = false
    error.value = ''
    loading.value = false
  }
)
onBeforeUnmount(() => generation++)
</script>
<style scoped>
.performance-current {
  font-size: 24px;
  font-weight: 700;
  margin-top: 24px;
}
.performance-comparison {
  color: var(--el-color-primary);
  line-height: 1.8;
}
p {
  line-height: 1.8;
}
</style>
