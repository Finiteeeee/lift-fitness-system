<template>
  <div v-loading="loading">
    <div class="page-heading">
      <div>
        <el-button text @click="router.push('/members')">返回会员列表</el-button>
        <h1>{{ data?.profile.username || '会员档案' }}</h1>
        <p>以真实画像与训练记录，支持下一次定制。</p>
      </div>
      <el-button
        type="primary"
        :disabled="!data || data.profile.status !== 1"
        @click="router.push(`/push?memberId=${id}`)"
        >为该会员定制计划</el-button
      >
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" /><template v-if="data"
      ><section class="panel">
        <h2>训练画像</h2>
        <dl class="profile-grid">
          <div v-for="[label, value] in profileFields" :key="label">
            <dt>{{ label }}</dt>
            <dd>{{ value }}</dd>
          </div>
        </dl>
      </section>
      <ActionPerformance :member-id="id" />
      <BodyHistory :member-id="id" />
      <WorkoutHistory :member-id="id" />
      <section class="panel section-gap">
        <div class="section-heading">
          <div>
            <h2>最近训练记录</h2>
            <p>最近40条训练记录</p>
          </div>
          <el-button @click="load">刷新</el-button>
        </div>
        <el-table :data="data.records" empty-text="该会员尚无训练记录，可先沟通目标并推送入门计划"
          ><el-table-column prop="trainDate" label="训练日期" min-width="130" /><el-table-column
            prop="actionName"
            label="动作"
            min-width="150"
          /><el-table-column label="负荷" min-width="100"
            ><template #default="{ row }">{{
              row.recordMode === 'DURATION'
                ? '计时'
                : row.recordMode === 'REPS_ONLY'
                  ? '自重'
                  : row.weight + ' kg'
            }}</template></el-table-column
          ><el-table-column label="组次" min-width="110"
            ><template #default="{ row }">{{
              row.recordMode === 'DURATION'
                ? row.durationSeconds + ' 秒'
                : row.sets + ' 组 × ' + row.reps + ' 次'
            }}</template></el-table-column
          ></el-table
        >
      </section></template
    >
  </div>
</template>
<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import WorkoutHistory from '../components/WorkoutHistory.vue'
import BodyHistory from '../components/BodyHistory.vue'
import ActionPerformance from '../components/ActionPerformance.vue'
import { getMember, type Detail } from '../api/coach'
const route = useRoute(),
  router = useRouter(),
  id = computed(() => Number(route.params.memberId)),
  data = ref<Detail | null>(null),
  loading = ref(false),
  error = ref('')
const profileFields = computed(() => {
  const d = data.value!
  return [
    ['目标', d.profile.goal || '未填写'],
    ['训练阶段', d.trainingPhase || '未填写'],
    [
      '训练经验',
      ({ BEGINNER: '入门', INTERMEDIATE: '中级', ADVANCED: '进阶' } as Record<string, string>)[
        d.fitnessLevel
      ] ||
        d.fitnessLevel ||
        '未填写'
    ],
    ['每周可训练', d.weeklyTrainingDays ? `${d.weeklyTrainingDays} 天` : '未填写'],
    ['身高', d.profile.height ? `${d.profile.height} cm` : '未填写'],
    ['档案体重（非测量记录）', d.profile.weight ? `${d.profile.weight} kg` : '未填写'],
    ['可用器械', d.availableEquipment || '未填写'],
    ['训练限制', d.trainingLimitations || '未填写']
  ]
})
let loadRequest = 0
async function load() {
  const request = ++loadRequest,
    memberId = id.value
  data.value = null
  loading.value = true
  error.value = ''
  try {
    const value = await getMember(memberId)
    if (request === loadRequest && memberId === id.value) data.value = value
  } catch (e) {
    if (request === loadRequest) error.value = e instanceof Error ? e.message : '档案加载失败'
  } finally {
    if (request === loadRequest) loading.value = false
  }
}
onMounted(load)
watch(id, load)
</script>
