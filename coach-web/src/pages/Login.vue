<template>
  <main class="login-screen">
    <section class="login-story">
      <router-link class="brand" to="/login"
        ><span class="brand-symbol">L</span><span>Lift</span></router-link
      >
      <h1>让每一份计划，<br />都有人认真跟进。</h1>
      <p>从训练记录读懂会员，<br />把你的专业，落到下一次训练。</p>
      <div class="story-rule"></div>
      <p class="muted">教练定制 · 会员自主选择 · 训练反馈</p>
    </section>
    <section class="login-panel">
      <div class="login-form">
        <h2>登录工作台</h2>
        <p class="muted">使用管理员授权的教练或管理员账号。</p>
        <el-form label-position="top" @submit.prevent="submit"
          ><el-form-item label="账号"
            ><el-input
              v-model="username"
              autocomplete="username"
              maxlength="64"
              placeholder="请输入账号" /></el-form-item
          ><el-form-item label="密码"
            ><el-input
              v-model="password"
              type="password"
              show-password
              autocomplete="current-password"
              maxlength="72"
              placeholder="请输入密码" /></el-form-item
          ><el-alert
            v-if="error"
            :title="error"
            type="error"
            :closable="false"
            show-icon
          /><el-button class="login-submit" type="primary" native-type="submit" :loading="busy"
            >登录工作台</el-button
          ></el-form
        >
        <p class="login-note">会员请在 Lift 会员端登录。首次管理员初始化请参照项目运行文档。</p>
      </div>
    </section>
  </main>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { login } from '../api/auth'
import { useUserStore } from '../store/user'
const username = ref(''),
  password = ref(''),
  error = ref(''),
  busy = ref(false),
  router = useRouter(),
  user = useUserStore()
async function submit() {
  if (busy.value) return
  error.value = ''
  if (!username.value.trim() || !password.value) {
    error.value = '请输入账号和密码'
    return
  }
  busy.value = true
  try {
    const value = await login(username.value.trim(), password.value)
    if (!['COACH', 'ADMIN'].includes(value.user.role))
      throw new Error('此账号为会员，请在会员端使用')
    user.setSession(value)
    await router.replace(value.user.role === 'ADMIN' ? '/bind' : '/')
  } catch (e) {
    error.value = e instanceof Error ? e.message : '登录失败，请重试'
  } finally {
    busy.value = false
  }
}
</script>
