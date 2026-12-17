<template>
  <el-config-provider :locale="zhCn">
    <router-view v-if="route.path === '/login'" />
    <div v-else class="workspace">
      <aside class="sidebar">
        <router-link class="brand" to="/"
          ><span class="brand-symbol">L</span
          ><span>Lift<small>教练工作台</small></span></router-link
        >
        <nav aria-label="工作台导航">
          <router-link
            v-for="item in nav"
            :key="item.path"
            :to="item.path"
            :class="{ active: route.path === item.path }"
            ><el-icon :size="21"><component :is="item.icon" /></el-icon
            >{{ item.label }}</router-link
          >
        </nav>
        <div class="sidebar-foot">以每一次训练<br />回应每一位会员。</div>
      </aside>
      <div class="work-area">
        <header class="topbar">
          <span>{{ route.meta.title }}</span>
          <div>
            <span class="identity"
              >{{ user.profile?.username }} ·
              {{ user.profile?.role === 'ADMIN' ? '管理员' : '教练' }}</span
            ><el-button text @click="signOut">退出登录</el-button>
          </div>
        </header>
        <main class="main-content"><router-view /></main>
      </div>
    </div>
  </el-config-provider>
</template>
<script setup lang="ts">
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { House, User, EditPen, Message, Connection } from '@element-plus/icons-vue'
import { useUserStore } from './store/user'
import { logout } from './api/auth'
import { session } from './api/request'
import { ElMessage } from 'element-plus'
const route = useRoute(),
  router = useRouter(),
  user = useUserStore()
const nav = computed(() =>
  user.profile?.role === 'ADMIN'
    ? [{ path: '/bind', label: '账号与绑定', icon: Connection }]
    : [
        { path: '/', label: '教练首页', icon: House },
        { path: '/members', label: '我的会员', icon: User },
        { path: '/push', label: '定制计划', icon: EditPen },
        { path: '/history', label: '推送记录', icon: Message }
      ]
)
router.afterEach(() => {
  user.profile = session()?.user || null
})
async function signOut() {
  try {
    await logout()
    user.setSession(null)
    await router.replace('/login')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '退出失败')
  }
}
</script>
