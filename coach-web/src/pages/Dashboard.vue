<template>
  <div v-loading="loading">
    <div class="page-heading">
      <div>
        <h1>把跟进，放在训练之前。</h1>
        <p>从会员的最近一次记录，安排今天的服务。</p>
      </div>
      <el-button @click="load">刷新数据</el-button>
    </div>
    <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
    <template v-if="data"
      ><div class="summary-strip">
        <router-link to="/members"
          ><strong>{{ data.totalMembers }}</strong
          ><span>名下会员</span></router-link
        ><router-link to="/members?filter=active"
          ><strong>{{ data.activeMembers7 }}</strong
          ><span>近7日完成过训练</span></router-link
        ><router-link to="/history"
          ><strong>{{ data.pendingPushes }}</strong
          ><span>待处理计划</span></router-link
        ><router-link to="/history"
          ><strong>{{ data.accepted30 }}</strong
          ><span>近30日已采纳</span></router-link
        >
      </div>
      <div class="dashboard-grid">
        <section class="panel">
          <div class="section-heading">
            <div>
              <h2>今天需要跟进</h2>
              <router-link to="/members?filter=follow">查看全部待跟进会员</router-link>
              <p>近7日未完成训练的启用会员，共 {{ data.followUps.length }} 位</p>
            </div>
          </div>
          <el-table
            class="followup-table"
            :data="data.followUps"
            empty-text="名下启用会员近7日均完成过训练，或暂无待跟进会员"
            ><el-table-column label="会员" min-width="130"
              ><template #default="{ row }"
                ><router-link :to="`/member/${row.id}`" class="person-link">{{
                  row.realName || row.username
                }}</router-link
                ><small class="block-muted">{{ row.goal || '目标未填写' }}</small></template
              ></el-table-column
            ><el-table-column label="最近完成训练" min-width="120"
              ><template #default="{ row }">{{
                row.lastTrainDate || '尚无记录'
              }}</template></el-table-column
            ><el-table-column label="跟进" width="210"
              ><template #default="{ row }"
                ><el-button type="primary" plain @click="router.push(`/member/${row.id}`)"
                  >查看档案</el-button
                ><el-button type="primary" @click="router.push(`/push?memberId=${row.id}`)"
                  >定制计划</el-button
                ></template
              ></el-table-column
            ></el-table
          >
          <div class="followup-mobile">
            <div v-for="member in data.followUps" :key="member.id" class="followup-row">
              <div>
                <b>{{ member.realName || member.username }}</b
                ><small class="block-muted"
                  >最近完成：{{ member.lastTrainDate || '尚无记录' }}</small
                >
              </div>
              <el-button type="primary" plain @click="router.push(`/member/${member.id}`)"
                >查看</el-button
              >
            </div>
            <p v-if="!data.followUps.length" class="muted">暂无待跟进会员。</p>
          </div>
        </section>
        <section class="panel">
          <div class="section-heading">
            <div>
              <h2>近7日完成训练次数</h2>
              <p>当前名下会员每天完成的训练场次</p>
            </div>
          </div>
          <ActivityChart
            v-if="stats"
            :data="stats.summary.trend.map((p) => ({ date: p.date, volume: p.sessions || 0 }))"
            label="近七日完成训练次数，单位场"
          />
          <div class="chart-foot">
            <span>近30日计划反馈</span
            ><span
              ><b>{{ data.accepted30 }}</b> 采纳 / <b>{{ data.rejected30 }}</b> 拒绝</span
            >
          </div>
          <p class="small muted">查看会员详情中的“动作成绩与进步”，再决定是否调整计划。</p>
        </section>
      </div>
      <section v-if="stats" class="panel section-gap">
        <div class="section-heading">
          <div>
            <h2>会员活跃度排行</h2>
            <p>近7日先按训练天数、再按完成场次排序；同分按会员编号，避免用负重容量比较不同会员。</p>
          </div>
        </div>
        <p class="muted small">当前名下会员累计 {{ stats.summary.completedSessions }} 场训练</p>
        <el-table :data="stats.ranking" empty-text="暂无绑定会员">
          <el-table-column label="会员" min-width="150"
            ><template #default="{ row }"
              ><router-link class="person-link" :to="`/member/${row.memberId}`">{{
                row.username
              }}</router-link></template
            ></el-table-column
          >
          <el-table-column prop="trainingDays7" label="训练天数" min-width="100" />
          <el-table-column prop="completedSessions7" label="完成场次" min-width="100" />
          <el-table-column label="成绩" min-width="130"
            ><template #default="{ row }"
              ><el-button text @click="router.push(`/member/${row.memberId}`)"
                >查看动作成绩</el-button
              ></template
            ></el-table-column
          >
        </el-table>
      </section></template
    >
  </div>
</template>
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getDashboard, type Dashboard } from '../api/coach'
import ActivityChart from '../components/ActivityChart.vue'
import { getCoachStats, type CoachStats } from '../api/stats'
const stats = ref<CoachStats | null>(null)
const data = ref<Dashboard | null>(null),
  loading = ref(false),
  error = ref(''),
  router = useRouter()
let generation = 0
async function load() {
  const n = ++generation
  loading.value = true
  error.value = ''
  try {
    const [dashboard, training] = await Promise.all([getDashboard(), getCoachStats()])
    if (n !== generation) return
    data.value = dashboard
    stats.value = training
  } catch (e) {
    if (n === generation) {
      data.value = null
      stats.value = null
      error.value = e instanceof Error ? e.message : '看板加载失败，请刷新重试'
    }
  } finally {
    if (n === generation) loading.value = false
  }
}
onMounted(load)
</script>
