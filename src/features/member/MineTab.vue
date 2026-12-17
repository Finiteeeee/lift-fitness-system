<template>
  <AppPage class="mine-page" tab="mine">
    <AppCard class="profile-card"
      ><view class="profile-top"
        ><view class="avatar">{{ (userStore.profile?.username || 'Lift').slice(0, 1) }}</view
        ><view class="profile-copy"
          ><text class="nickname">{{ userStore.profile?.username || '未登录' }}</text
          ><text class="member">{{
            userStore.profile ? '记录每一次提升' : '登录后查看训练数据'
          }}</text></view
        ></view
      ><view class="profile-stats"
        ><view
          ><text class="stat-value">{{ stats?.trainingDays ?? '—' }}</text
          ><text class="stat-label">训练天数</text></view
        ><view class="stat-divider"></view
        ><view
          ><text class="stat-value">{{ stats?.completedSessions ?? '—' }}</text
          ><text class="stat-label">完成训练（场）</text></view
        ><view class="stat-divider"></view
        ><view
          ><text class="stat-value">{{ userStore.profile?.goal || '增肌' }}</text
          ><text class="stat-label">当前目标</text></view
        ></view
      ></AppCard
    >
    <AppCard v-if="userStore.profile?.role === 'MEMBER'" class="stats-card">
      <view class="trend-heading"
        ><text>近7日训练次数</text
        ><button class="refresh-stats" @click="refreshStats">刷新</button></view
      >
      <text v-if="statsLoading" class="stats-note">正在读取训练数据…</text>
      <text v-else-if="statsError" class="stats-note" @click="refreshStats"
        >{{ statsError }}，点击重试</text
      >
      <template v-else-if="stats">
        <VolumeTrend
          :points="stats.trend.map((p) => ({ date: p.date, volume: p.sessions || 0 }))"
          empty-label="近7日暂无已完成训练"
        />
        <text class="stats-note">每天完成的训练场次；同一天可以训练多次。</text>
        <text v-if="stats.legacyRecords" class="stats-note"
          >另有 {{ stats.legacyRecords }} 条旧动作记录，未关联场次，不计入本看板。</text
        >
      </template>
    </AppCard>
    <AppCard
      v-if="userStore.profile?.role === 'MEMBER'"
      class="history-entry"
      interactive
      @click="go('/pages/history/index')"
      ><view
        ><text class="history-entry-title">训练历史</text
        ><text class="history-entry-note">回看每次训练的动作与负荷</text></view
      ><text>查看</text></AppCard
    >
    <AppCard
      v-if="userStore.profile?.role === 'MEMBER'"
      class="performance-entry"
      interactive
      @click="go('/pages/performance/index')"
      ><view
        ><text class="history-entry-title">动作成绩与进步</text
        ><text class="history-entry-note">对比上次重量与次数，查看个人最佳</text></view
      ><text>查看</text></AppCard
    >
    <AppCard class="login-entry" @click="go('/pages/login/login')" interactive
      ><text>{{ userStore.profile ? '切换账号' : '登录 / 注册账号' }}</text
      ><text>›</text></AppCard
    >
    <AppCard v-if="userStore.profile" class="login-entry" @click="signOut" interactive>
      <text>退出登录</text><text>›</text>
    </AppCard>
    <AppCard
      v-if="userStore.profile?.role === 'MEMBER'"
      class="login-entry inbox-entry"
      @click="go('/pages/push/index')"
      interactive
    >
      <text>教练消息</text><text>{{ unread > 0 ? unread + ' 条未读' : '查看计划推送' }}</text>
    </AppCard>
    <AppCard
      v-if="userStore.profile?.role === 'MEMBER'"
      class="body-entry"
      interactive
      @click="go('/pages/body/index')"
      ><view
        ><text class="history-entry-title">身体数据与趋势</text
        ><text class="history-entry-note">记录体重、体脂率和腰围，回看真实变化</text></view
      ><text>查看</text></AppCard
    >
    <view class="section-title">训练档案</view>
    <AppCard class="status-card" interactive @click="openProfile"
      ><view class="status-icon">↗</view
      ><view class="status-copy"
        ><text class="status-title">目标：{{ userStore.profile?.goal || '登录后设置' }}</text
        ><text class="status-desc">设置目标、等级、器械和训练限制</text></view
      ><text class="status-arrow">›</text></AppCard
    >
  </AppPage>
</template>

<script setup lang="ts">
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import VolumeTrend from '../../components/VolumeTrend.vue'
import { getMyStats, type TrainingStats } from '../../api/stats'
import { useUserStore } from '../../store/user'
import { logout } from '../../api/user'
import { getPushUnreadCount } from '../../api/push'
import { ref } from 'vue'
import { useMemberState, useMemberTab } from '../../navigation/member-tabs'
const userStore = useUserStore()
const { unread, stats, statsLoading, statsError, statsVersion } = useMemberState('mine', () => ({
  unread: ref(0),
  stats: ref<TrainingStats | null>(null),
  statsLoading: ref(false),
  statsError: ref(''),
  statsVersion: ref(0)
}))
async function refreshStats() {
  const owner = userStore.profile?.id
  const request = ++statsVersion.value
  const current = () => request === statsVersion.value && owner === userStore.profile?.id
  if (userStore.profile?.role !== 'MEMBER') {
    stats.value = null
    return
  }
  statsLoading.value = true
  statsError.value = ''
  try {
    const result = await getMyStats()
    if (current()) stats.value = result
  } catch (error) {
    if (!current()) return
    statsError.value = error instanceof Error ? error.message : '统计读取失败'
  } finally {
    if (current()) statsLoading.value = false
  }
}
function openProfile() {
  uni.navigateTo({ url: userStore.profile ? '/pages/profile/index' : '/pages/login/login' })
}
let inboxTimer
async function refreshUnread() {
  const owner = userStore.profile?.id
  if (userStore.profile?.role === 'MEMBER')
    try {
      const count = await getPushUnreadCount()
      if (owner === userStore.profile?.id) unread.value = count
    } catch {
      unread.value = 0
    }
}
function stopInboxTimer() {
  clearInterval(inboxTimer)
}
useMemberTab(
  'mine',
  () => {
    stopInboxTimer()
    void refreshUnread()
    void refreshStats()
    inboxTimer = setInterval(refreshUnread, 30000)
  },
  stopInboxTimer
)
async function signOut() {
  try {
    await logout()
    userStore.clearProfile()
    uni.redirectTo({ url: '/pages/login/login' })
  } catch (error) {
    uni.showToast({
      title: error instanceof Error ? error.message : '退出失败，请重试',
      icon: 'none'
    })
  }
}
function go(url) {
  uni.redirectTo({ url })
}
</script>

<style scoped>
.stats-card {
  margin-top: 16px;
  padding: 20px 16px;
}
.trend-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
  font-weight: 700;
}
.refresh-stats {
  margin: 0;
  background: transparent;
  color: var(--color-accent);
  font-size: 12px;
  padding: 0 8px;
}
.stats-note {
  display: block;
  font-size: 12px;
  color: var(--color-muted);
  margin-top: 12px;
  line-height: 1.7;
}
.profile-card {
  padding: 20px;
}
.profile-top {
  display: flex;
  align-items: center;
  gap: 13px;
}
.avatar {
  display: grid;
  width: 57px;
  height: 57px;
  flex: none;
  place-items: center;
  border: 1px solid var(--color-accent-edge);
  border-radius: 50%;
  background: var(--color-accent-wash);
  color: var(--color-accent);
  font-size: 25px;
  font-weight: 800;
}
.profile-copy {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 6px;
}
.nickname {
  font-size: 18px;
  font-weight: 800;
  overflow-wrap: anywhere;
}
.member,
.stat-label {
  color: var(--color-muted);
  font-size: 11px;
}
.settings {
  color: var(--color-muted);
  font-size: 20px;
}
.profile-stats {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--color-edge);
}
.profile-stats > view:not(.stat-divider) {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}
.stat-value {
  max-width: 100%;
  overflow-wrap: anywhere;
  text-align: center;
  color: #e8f5b6;
  font-size: 18px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.stat-divider {
  width: 1px;
  height: 25px;
  background: var(--color-edge);
}
.login-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 13px;
  padding: 15px 17px;
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 700;
}
.section-title {
  margin: 27px 2px 12px;
}
.status-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 15px;
}
.status-icon,
.menu-icon {
  display: grid;
  width: 44px;
  height: 44px;
  flex: none;
  place-items: center;
  border-radius: 14px;
  background: var(--color-accent-wash);
  color: #d9ff62;
  font-size: 23px;
}
.status-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 5px;
}
.status-title {
  font-size: 14px;
  font-weight: 750;
}
.status-desc {
  color: var(--color-muted);
  font-size: 12px;
}
.status-arrow {
  color: var(--color-muted);
  font-size: 24px;
}
.menu-card {
  margin-top: 15px;
  padding: 3px 15px;
}
.menu-row {
  display: flex;
  min-height: 58px;
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid var(--color-edge);
}
.menu-row:last-child {
  border: 0;
}
.menu-icon {
  width: 30px;
  height: 30px;
  border-radius: 10px;
  font-size: 16px;
}
.menu-label {
  flex: 1;
  font-size: 13px;
  font-weight: 600;
}
.menu-value {
  color: var(--color-muted);
  font-size: 12px;
}
.history-entry,
.body-entry,
.performance-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px;
  margin: 16px 0;
  color: var(--color-accent);
  font-size: 13px;
}
.history-entry-title {
  display: block;
  color: var(--color-text);
  font-size: 16px;
  font-weight: 600;
}
.history-entry-note {
  display: block;
  margin-top: 4px;
  color: var(--color-muted);
  font-size: 12px;
}
</style>
