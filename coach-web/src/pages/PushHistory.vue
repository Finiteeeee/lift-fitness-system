<template>
  <div class="page-heading">
    <div>
      <h1>每一份计划，都有回应。</h1>
      <p>查看会员采纳、拒绝与待处理状态。</p>
    </div>
    <el-button @click="load">刷新反馈</el-button>
  </div>
  <section class="panel" v-loading="loading">
    <el-alert v-if="error" :title="error" type="error" :closable="false" /><el-table
      :data="data?.items || []"
      empty-text="尚未发送计划，前往定制计划开始服务"
      ><el-table-column prop="planName" label="计划" min-width="180" /><el-table-column
        prop="memberName"
        label="会员"
        min-width="120"
      /><el-table-column label="反馈" min-width="100"
        ><template #default="{ row }"
          ><el-tag
            :type="
              row.status === 'ACCEPTED' ? 'success' : row.status === 'REJECTED' ? 'warning' : 'info'
            "
            >{{ statusText[row.status] || row.status }}</el-tag
          ></template
        ></el-table-column
      ><el-table-column label="教练备注 / 拒绝原因" min-width="220"
        ><template #default="{ row }"
          ><span>{{ row.coachNote || '无备注' }}</span
          ><small v-if="row.rejectReason" class="block-muted"
            >会员回复：{{ row.rejectReason }}</small
          ></template
        ></el-table-column
      ><el-table-column label="发送时间" min-width="160"
        ><template #default="{ row }">{{
          row.sentAt.replace('T', ' ').slice(0, 16)
        }}</template></el-table-column
      ></el-table
    ><el-pagination
      v-if="data && data.total > 20"
      class="section-gap"
      layout="prev,pager,next"
      :total="data.total"
      :page-size="20"
      v-model:current-page="page"
      @current-change="load"
    />
  </section>
</template>
<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { getHistory, statusText, type PushPage } from '../api/coach'
const data = ref<PushPage | null>(null),
  page = ref(1),
  loading = ref(false),
  error = ref('')
let timer: ReturnType<typeof setInterval> | undefined
async function load() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    data.value = await getHistory(page.value)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '反馈读取失败'
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  void load()
  timer = setInterval(() => {
    if (!document.hidden) void load()
  }, 30000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>
