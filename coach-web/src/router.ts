import { createRouter, createWebHashHistory } from 'vue-router'
import { session, saveSession } from './api/request'
import { me } from './api/auth'
const routes = [
  {
    path: '/login',
    component: () => import('./pages/Login.vue'),
    meta: { public: true, title: '登录' }
  },
  {
    path: '/',
    component: () => import('./pages/Dashboard.vue'),
    meta: { role: 'COACH', title: '教练首页' }
  },
  {
    path: '/members',
    component: () => import('./pages/Members.vue'),
    meta: { role: 'COACH', title: '我的会员' }
  },
  {
    path: '/member/:memberId',
    component: () => import('./pages/MemberDetail.vue'),
    meta: { role: 'COACH', title: '会员详情' }
  },
  {
    path: '/push',
    component: () => import('./pages/PushPlan.vue'),
    meta: { role: 'COACH', title: '定制计划' }
  },
  {
    path: '/history',
    component: () => import('./pages/PushHistory.vue'),
    meta: { role: 'COACH', title: '推送记录' }
  },
  {
    path: '/bind',
    component: () => import('./pages/BindMember.vue'),
    meta: { role: 'ADMIN', title: '账号与绑定' }
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]
const router = createRouter({ history: createWebHashHistory(), routes })
router.beforeEach(async (to) => {
  if (to.meta.public) return true
  const value = session()
  if (!value) return '/login'
  try {
    const profile = await me()
    saveSession({ ...value, user: profile })
    if (!['ADMIN', 'COACH'].includes(profile.role)) {
      saveSession(null)
      return '/login'
    }
    if (to.meta.role !== profile.role) return profile.role === 'ADMIN' ? '/bind' : '/'
    return true
  } catch (error) {
    if (!session()) return '/login'
    // A temporary network outage must not cause an infinite login/redirect loop.
    return true
  }
})
window.addEventListener('lift:expired', () => void router.replace('/login'))
export default router
