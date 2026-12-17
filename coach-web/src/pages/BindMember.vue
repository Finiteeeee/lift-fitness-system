<template>
  <div class="page-heading">
    <div>
      <h1>账号与教练绑定</h1>
      <p>仅管理本机构账号。一个会员同时只有一位有效主教练。</p>
    </div>
    <el-button @click="load">刷新</el-button>
  </div>
  <el-alert v-if="error" :title="error" type="error" :closable="false" />
  <section class="panel" v-loading="loading">
    <h2>授权账号</h2>
    <p class="muted small">
      新会员先在会员端注册，再由管理员授权教练。变更角色会使旧登录凭证失效。
    </p>
    <el-table :data="users" empty-text="暂无机构账号"
      ><el-table-column prop="username" label="账号" min-width="150" /><el-table-column
        label="角色"
        min-width="150"
        ><template #default="{ row }"
          ><el-select
            v-model="row.role"
            :disabled="row.id === self"
            :aria-label="`${row.username}的角色`"
            @change="roleChanged(row.id, String($event))"
            ><el-option label="会员" value="MEMBER" /><el-option
              label="教练"
              value="COACH" /><el-option
              label="管理员"
              value="ADMIN" /></el-select></template></el-table-column
      ><el-table-column label="状态" min-width="110"
        ><template #default="{ row }">{{
          row.status === 1 ? '启用' : '停用'
        }}</template></el-table-column
      ><el-table-column label="账号操作" min-width="130"
        ><template #default="{ row }"
          ><el-button :disabled="row.id === self" text @click="toggleStatus(row)">{{
            row.status === 1 ? '停用账号' : '启用账号'
          }}</el-button></template
        ></el-table-column
      ></el-table
    >
  </section>
  <section class="panel section-gap">
    <h2>分配或变更主教练</h2>
    <div class="form-grid section-gap">
      <el-select v-model="coachId" placeholder="选择启用的教练" aria-label="教练"
        ><el-option
          v-for="u in users.filter((u) => u.role === 'COACH' && u.status === 1)"
          :key="u.id"
          :label="u.username"
          :value="u.id" /></el-select
      ><el-select v-model="memberId" placeholder="选择启用的会员" aria-label="会员"
        ><el-option
          v-for="u in users.filter((u) => u.role === 'MEMBER' && u.status === 1)"
          :key="u.id"
          :label="u.username"
          :value="u.id"
      /></el-select>
    </div>
    <div class="send-footer">
      <p>转教练会保留旧绑定历史，并撤销原教练未处理的推送。</p>
      <el-button type="primary" :disabled="!coachId || !memberId" :loading="saving" @click="bind"
        >确认绑定</el-button
      >
    </div>
    <h3 class="section-gap">当前有效绑定</h3>
    <el-table :data="bindings" empty-text="暂无有效绑定"
      ><el-table-column prop="memberName" label="会员" /><el-table-column
        prop="coachName"
        label="主教练"
      /><el-table-column label="操作" width="120"
        ><template #default="{ row }"
          ><el-button text type="warning" @click="unbind(row.memberId)"
            >解除绑定</el-button
          ></template
        ></el-table-column
      ></el-table
    >
  </section>
</template>
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getUsers,
  setRole,
  setStatus,
  bindMember,
  unbindMember,
  getBindings,
  type Binding
} from '../api/admin'
import { session, type Profile } from '../api/request'
const users = ref<Profile[]>([]),
  bindings = ref<Binding[]>([]),
  self = session()?.user.id,
  coachId = ref<number>(),
  memberId = ref<number>(),
  loading = ref(false),
  saving = ref(false),
  error = ref('')
async function load() {
  loading.value = true
  error.value = ''
  try {
    ;[users.value, bindings.value] = await Promise.all([getUsers(), getBindings()])
  } catch (e) {
    error.value = e instanceof Error ? e.message : '账号读取失败'
  } finally {
    loading.value = false
  }
}
async function roleChanged(id: number, role: string) {
  try {
    await setRole(id, role)
    ElMessage.success('角色已更新')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '更新失败')
  } finally {
    await load()
  }
}
async function toggleStatus(row: Profile) {
  try {
    await ElMessageBox.confirm(
      `确认${row.status === 1 ? '停用' : '启用'}账号 ${row.username}？`,
      '账号状态',
      { confirmButtonText: '确认', cancelButtonText: '取消' }
    )
    await setStatus(row.id, row.status === 1 ? 0 : 1)
    await load()
  } catch (e) {
    if (e instanceof Error) ElMessage.error(e.message)
  }
}
async function bind() {
  if (!coachId.value || !memberId.value || saving.value) return
  try {
    await ElMessageBox.confirm('若会员已有教练，将结束原绑定并撤销其待处理推送。', '确认分配', {
      confirmButtonText: '确认绑定',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  saving.value = true
  try {
    await bindMember(coachId.value, memberId.value)
    ElMessage.success('绑定已更新')
    await load()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '绑定失败')
  } finally {
    saving.value = false
  }
}
async function unbind(id: number) {
  try {
    await ElMessageBox.confirm(
      '解除后，原教练将无法读取该会员档案，未处理推送将撤销。',
      '解除绑定',
      { confirmButtonText: '解除绑定', cancelButtonText: '取消' }
    )
    await unbindMember(id)
    await load()
  } catch (e) {
    if (e instanceof Error) ElMessage.error(e.message)
  }
}
onMounted(load)
</script>
