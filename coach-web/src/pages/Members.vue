<template>
  <div class="page-heading">
    <div>
      <h1>我的会员</h1>
      <p>以已完成训练场次判断活跃度；旧版零散记录仅供历史参考。</p>
    </div>
    <el-button @click="load">刷新</el-button>
  </div>
  <section class="panel" v-loading="loading">
    <div class="table-tools">
      <el-input
        v-model="search"
        clearable
        placeholder="搜索姓名、账号或目标"
        aria-label="搜索会员"
      /><el-select v-model="filter" aria-label="训练状态筛选"
        ><el-option label="全部会员" value="all" /><el-option
          label="近7日有训练"
          value="active" /><el-option label="近7日未完成训练" value="follow" /></el-select
      ><span class="muted">{{ visible.length }} 位会员</span>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table :data="visible" empty-text="暂无匹配会员；请联系管理员建立教练绑定"
      ><el-table-column label="会员" min-width="170"
        ><template #default="{ row }"
          ><router-link class="person-link" :to="`/member/${row.id}`">{{
            row.realName || row.username
          }}</router-link
          ><small class="block-muted">{{ row.username }}</small></template
        ></el-table-column
      ><el-table-column prop="goal" label="训练目标" min-width="100" /><el-table-column
        label="近7日训练"
        min-width="110"
        ><template #default="{ row }">{{ row.trainingDays7 }} 天</template></el-table-column
      ><el-table-column label="最近完成训练" min-width="120"
        ><template #default="{ row }">{{
          row.lastTrainDate || '尚无记录'
        }}</template></el-table-column
      ><el-table-column label="账号" width="90"
        ><template #default="{ row }"
          ><el-tag :type="row.status === 1 ? 'success' : 'info'">{{
            row.status === 1 ? '启用' : '停用'
          }}</el-tag></template
        ></el-table-column
      ><el-table-column label="服务" width="190"
        ><template #default="{ row }"
          ><el-button text @click="router.push(`/member/${row.id}`)">查看档案</el-button
          ><el-button
            type="primary"
            plain
            :disabled="row.status !== 1"
            @click="router.push(`/push?memberId=${row.id}`)"
            >定制计划</el-button
          ></template
        ></el-table-column
      ></el-table
    >
  </section>
</template>
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getMembers, type Member } from '../api/coach'
const route = useRoute(),
  router = useRouter(),
  members = ref<Member[]>([]),
  search = ref(''),
  filter = ref(
    ['active', 'follow'].includes(String(route.query.filter)) ? String(route.query.filter) : 'all'
  ),
  loading = ref(false),
  error = ref('')
const visible = computed(() =>
  members.value.filter(
    (m) =>
      `${m.username} ${m.realName || ''} ${m.goal || ''}`.includes(search.value.trim()) &&
      (filter.value === 'all' ||
        (filter.value === 'active' && m.status === 1 && m.trainingDays7 > 0) ||
        (filter.value === 'follow' && m.status === 1 && m.trainingDays7 === 0))
  )
)
async function load() {
  loading.value = true
  error.value = ''
  try {
    members.value = await getMembers()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '会员加载失败'
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>
