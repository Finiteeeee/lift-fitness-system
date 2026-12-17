<template>
  <AppPage class="login-page" tab="mine">
    <AppBackButton label="返回我的" :disabled="submitting" @click="goBack" />
    <view class="page-header">
      <text class="page-title">登录 / 注册</text>
      <text class="page-subtitle">首次登录将自动创建健身档案</text>
    </view>
    <AppCard class="form-card">
      <label class="field-label" for="username">账号</label>
      <input
        id="username"
        v-model="username"
        class="field-input app-input"
        placeholder="请输入用户名"
        maxlength="64"
      />
      <label class="field-label password-label" for="password">密码</label>
      <input
        id="password"
        v-model="password"
        class="field-input app-input"
        placeholder="请输入密码"
        password
        maxlength="64"
      />
      <button class="submit-button primary-button" :disabled="submitting" @click="submit">
        {{ submitting ? '正在登录…' : '登录 / 注册' }}
      </button>
    </AppCard>
  </AppPage>
</template>

<script setup lang="ts">
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import { ref } from 'vue'
import { loginOrRegister } from '../../api/user'
import { useUserStore } from '../../store/user'

const username = ref('')
const password = ref('')
const submitting = ref(false)
const userStore = useUserStore()

async function submit() {
  const normalizedUsername = username.value.trim()
  if (!normalizedUsername || !password.value) {
    uni.showToast({ title: '请输入账号和密码', icon: 'none' })
    return
  }

  submitting.value = true
  try {
    const session = await loginOrRegister(normalizedUsername, password.value)
    userStore.setSession(session)
    uni.showToast({ title: '登录成功', icon: 'success' })
    setTimeout(() => uni.redirectTo({ url: '/pages/mine/index' }), 400)
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '登录失败，请重试',
      icon: 'none'
    })
  } finally {
    submitting.value = false
  }
}

function goBack() {
  uni.redirectTo({ url: '/pages/mine/index' })
}
</script>

<style scoped>
.page-header {
  margin-bottom: 26px;
}
.form-card {
  padding: 22px;
}
.password-label {
  margin-top: 20px;
}
.submit-button {
  margin-top: 26px;
}
</style>
