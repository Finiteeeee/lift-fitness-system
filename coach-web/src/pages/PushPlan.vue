<template>
  <div class="page-heading">
    <div>
      <h1>为会员定制下一次训练</h1>
      <p>结合画像调整动作、组次与备注。发送后等待会员自主选择。</p>
    </div>
    <el-button @click="router.push('/history')">查看推送记录</el-button>
  </div>
  <p v-if="sent" class="send-result" role="status" aria-live="polite">
    计划已发送，等待会员采纳或拒绝。
  </p>
  <el-alert v-if="error" :title="error" type="error" :closable="false" /><el-form
    label-position="top"
    :disabled="sending || sent || confirming || recommending"
    @submit.prevent="send"
    ><section class="panel" v-loading="loading">
      <div class="form-grid">
        <el-form-item label="接收会员"
          ><el-select
            v-model="memberId"
            :disabled="recommending || sending"
            filterable
            placeholder="请选择名下会员"
            @change="loadProfile"
            ><el-option
              v-for="member in members.filter((m) => m.status === 1)"
              :key="member.id"
              :label="member.realName || member.username"
              :value="member.id" /></el-select></el-form-item
        ><el-form-item label="计划名称"
          ><el-input v-model="planName" maxlength="100" placeholder="例如：周一胸部与三头训练"
        /></el-form-item>
      </div>
      <div v-if="profile" class="member-context">
        <b>{{ profile.profile.username }}</b
        ><span>目标：{{ profile.profile.goal || '未填写' }}</span
        ><span>训练限制：{{ profile.trainingLimitations || '未填写，请先与会员沟通' }}</span
        ><router-link :to="`/member/${memberId}`">查看完整档案</router-link>
      </div>
    </section>
    <section class="panel section-gap">
      <div class="section-heading">
        <div>
          <h2>动作与训练组次</h2>
          <p>每个动作1–99组、1–99次，最多30个动作</p>
        </div>
        <el-button
          :disabled="!memberId || profile?.profile.id !== memberId || sending"
          :loading="recommending"
          @click="recommend"
          >获取算法建议</el-button
        >
      </div>
      <div v-if="recommendation" class="recommendation-explanation">
        <b>推荐依据 · {{ recommendation.ruleVersion }}</b>
        <p v-if="appliedRecommendation" class="intervention-summary">{{ intervention }}</p>
        <p v-for="reason in recommendation.reasons" :key="reason">{{ reason }}</p>
        <p v-for="warning in recommendation.warnings" :key="warning">{{ warning }}</p>
        <details v-if="recommendation.actions.length">
          <summary>查看每个动作的匹配分与理由</summary>
          <p v-for="action in recommendation.actions" :key="action.actionId">
            <b>{{ action.name }} · {{ action.score }}分</b><br />{{ action.reasons.join('；') }}
          </p>
        </details>
      </div>
      <div class="table-tools">
        <el-select
          v-model="actionToAdd"
          filterable
          placeholder="搜索并选择动作"
          aria-label="选择动作"
          ><el-option
            v-for="action in actions.filter((a) => !selected.some((s) => s.actionId === a.id))"
            :key="action.id"
            :label="`${action.name} / ${action.targetMuscle} / ${action.equipment || '自重'}`"
            :value="action.id" /></el-select
        ><el-button :disabled="!actionToAdd || selected.length >= 30" @click="addAction"
          >添加动作</el-button
        >
      </div>
      <el-table :data="selected" empty-text="请从动作库添加动作，再调整组次"
        ><el-table-column label="顺序" width="75"
          ><template #default="{ $index }">{{ $index + 1 }}</template></el-table-column
        ><el-table-column label="动作" min-width="180"
          ><template #default="{ row }"
            ><b>{{ actions.find((a) => a.id === row.actionId)?.name }}</b
            ><small class="block-muted">{{
              actions.find((a) => a.id === row.actionId)?.equipment || '自重'
            }}</small></template
          ></el-table-column
        ><el-table-column label="组数" min-width="170"
          ><template #default="{ row }"
            ><el-input-number
              v-model="row.sets"
              :min="1"
              :max="99"
              :precision="0"
              aria-label="训练组数" /></template></el-table-column
        ><el-table-column label="每组次数" min-width="170"
          ><template #default="{ row }"
            ><el-input-number
              v-model="row.reps"
              :min="1"
              :max="99"
              :precision="0"
              aria-label="每组次数" /></template></el-table-column
        ><el-table-column label="操作" width="85"
          ><template #default="{ $index }"
            ><el-button text type="danger" @click="selected.splice($index, 1)"
              >移除</el-button
            ></template
          ></el-table-column
        ></el-table
      ><el-form-item class="section-gap" label="教练备注"
        ><el-input
          v-model="note"
          type="textarea"
          :rows="3"
          maxlength="1000"
          show-word-limit
          placeholder="说明选择这些动作的原因、负荷建议与注意事项"
      /></el-form-item>
      <div class="send-footer">
        <el-button
          type="primary"
          native-type="submit"
          :loading="sending"
          class="send-plan-button"
          :class="{ 'is-sent': sent }"
          :aria-busy="sending"
          :disabled="
            !memberId ||
            profile?.profile.id !== memberId ||
            !planName.trim() ||
            !selected.length ||
            sent ||
            confirming ||
            recommending
          "
          ><span v-if="sent" class="send-check" aria-hidden="true" />{{
            sent ? '已发送' : sending ? '正在发送…' : '发送定制计划'
          }}</el-button
        >
      </div>
    </section></el-form
  >
</template>
<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getRecommendation, type Recommendation } from '../api/recommend'
import {
  getMembers,
  getActions,
  getMember,
  pushPlan,
  type Member,
  type Action,
  type PlanAction,
  type Detail
} from '../api/coach'
const route = useRoute(),
  router = useRouter(),
  memberId = ref<number>(),
  members = ref<Member[]>([]),
  actions = ref<Action[]>([]),
  selected = ref<PlanAction[]>([]),
  profile = ref<Detail | null>(null),
  actionToAdd = ref<number>(),
  planName = ref(''),
  note = ref(''),
  loading = ref(false),
  sending = ref(false),
  sent = ref(false),
  confirming = ref(false),
  error = ref('')
const recommendation = ref<Recommendation | null>(null),
  recommending = ref(false),
  appliedRecommendation = ref<Recommendation | null>(null)
const intervention = computed(() => {
  const original = appliedRecommendation.value?.actions || []
  const added = selected.value.filter(
    (a) => !original.some((o) => o.actionId === a.actionId)
  ).length
  const removed = original.filter(
    (o) => !selected.value.some((a) => a.actionId === o.actionId)
  ).length
  const adjusted = selected.value.filter((a) =>
    original.some((o) => o.actionId === a.actionId && (o.sets !== a.sets || o.reps !== a.reps))
  ).length
  return `对比算法原稿：新增${added}个、移除${removed}个、调整组次${adjusted}个。当前内容需教练审核，发送后由会员决定是否采纳。`
})
let returnTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  if (returnTimer) clearTimeout(returnTimer)
})
async function loadProfile() {
  profile.value = null
  recommendation.value = null
  appliedRecommendation.value = null
  const id = memberId.value
  if (id)
    try {
      const value = await getMember(id)
      if (memberId.value === id) profile.value = value
    } catch (e) {
      ElMessage.error(e instanceof Error ? e.message : '画像读取失败')
    }
}
onMounted(async () => {
  loading.value = true
  try {
    ;[members.value, actions.value] = await Promise.all([getMembers(), getActions()])
    const id = Number(route.query.memberId)
    if (members.value.some((m) => m.id === id && m.status === 1)) {
      memberId.value = id
      await loadProfile()
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '初始化失败，请刷新重试'
  } finally {
    loading.value = false
  }
})
function addAction() {
  if (actionToAdd.value && !selected.value.some((a) => a.actionId === actionToAdd.value)) {
    selected.value.push({
      actionId: actionToAdd.value,
      sets: 4,
      reps: 8,
      sortOrder: selected.value.length
    })
    actionToAdd.value = undefined
  }
}
async function recommend() {
  if (!memberId.value || recommending.value || sending.value || sent.value || confirming.value)
    return
  const id = memberId.value
  recommending.value = true
  try {
    if (planName.value.trim() || selected.value.length || note.value.trim()) {
      try {
        await ElMessageBox.confirm(
          '应用算法建议会替换计划名称、动作、组次和备注；计划仍需你审核后发送。',
          '替换编辑内容',
          { confirmButtonText: '获取并替换', cancelButtonText: '保留当前内容' }
        )
      } catch {
        return
      }
    }
    const result = await getRecommendation(id)
    if (memberId.value !== id) return
    recommendation.value = result
    if (!result.actions.length) {
      ElMessage.warning('暂未生成可用动作，请查看推荐依据；当前编辑内容已保留')
      return
    }
    selected.value = result.actions.map((a) => ({
      actionId: a.actionId,
      sets: a.sets,
      reps: a.reps,
      sortOrder: a.sortOrder
    }))
    appliedRecommendation.value = result
    planName.value = result.planName
    note.value = (
      `规则建议 ${result.ruleVersion}：\n` +
      result.actions.map((a) => `${a.name}：${a.reasons.join('；')}`).join('\n')
    ).slice(0, 1000)
    ElMessage.success('已填入建议，请审核动作与组次后发送')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '算法建议获取失败，编辑内容已保留')
  } finally {
    recommending.value = false
  }
}
async function send() {
  if (
    sending.value ||
    sent.value ||
    confirming.value ||
    recommending.value ||
    !memberId.value ||
    profile.value?.profile.id !== memberId.value ||
    !planName.value.trim() ||
    !selected.value.length
  )
    return
  confirming.value = true
  try {
    await ElMessageBox.confirm(
      `将“${planName.value.trim()}”发送给 ${profile.value?.profile.username || '该会员'}，等待会员采纳或拒绝。`,
      '确认发送',
      { confirmButtonText: '发送计划', cancelButtonText: '继续编辑', type: 'info' }
    )
  } catch {
    return
  } finally {
    confirming.value = false
  }
  sending.value = true
  error.value = ''
  try {
    await pushPlan({
      recommendationId: appliedRecommendation.value?.recommendationId,
      memberId: memberId.value,
      planName: planName.value.trim(),
      coachNote: note.value,
      actions: selected.value.map((a, i) => ({ ...a, sortOrder: i }))
    })
    sent.value = true
    returnTimer = setTimeout(() => {
      void router.push('/history').catch(() => ElMessage.info('计划已发送，请点击查看推送记录'))
    }, 900)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '发送失败，请重试'
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>
.send-plan-button {
  transition: transform 150ms ease;
}
.send-plan-button:not(:disabled):active {
  transform: scale(0.97);
}
.send-plan-button.is-sent {
  opacity: 1;
}
.send-check {
  display: inline-block;
  width: 9px;
  height: 15px;
  margin: -5px 10px 0 0;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  animation: send-confirm 0.2s ease-out;
}
@keyframes send-confirm {
  from {
    opacity: 0;
    transform: rotate(45deg) scale(0.95);
  }
  to {
    opacity: 1;
    transform: rotate(45deg) scale(1);
  }
}
.send-result {
  color: var(--accent);
}
@media (prefers-reduced-motion: reduce) {
  .send-plan-button {
    transition: none;
  }
  .send-check {
    animation: none;
  }
}
</style>
