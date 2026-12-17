<template>
  <AppPage tab="mine" class="push-page">
    <AppBackButton label="返回我的" @click="goMine" />
    <view class="page-header"
      ><text class="page-title">教练消息</text
      ><text class="page-subtitle">{{ unread }} 条未读 · 训练方案由你决定</text></view
    >
    <view class="inbox-tools"
      ><button class="subtle-button" :disabled="loading" @click="load(false)">刷新消息</button
      ><button class="subtle-button" @click="goHome">今日训练</button></view
    >
    <AppCard v-if="error" class="inbox-message"
      ><text>{{ error }}</text
      ><button class="subtle-button" @click="load(false)">重新加载</button></AppCard
    >
    <AppCard v-else-if="loading && !items.length" class="inbox-message">正在读取教练消息…</AppCard>
    <AppCard v-else-if="!items.length" class="inbox-message"
      ><text class="empty-title">暂时没有教练计划</text
      ><text class="page-subtitle">教练发送后会显示在这里，你可以自主采纳或拒绝。</text></AppCard
    >
    <view class="push-list"
      ><AppCard v-for="item in items" :key="item.id" class="push-card">
        <view class="push-meta"
          ><text>{{ item.coachName }} 教练</text
          ><text class="status" :class="{ accepted: item.status === 'ACCEPTED' }">{{
            pushStatus[item.status] || item.status
          }}</text></view
        >
        <text class="push-name">{{ item.planName }}</text
        ><text class="push-date"
          >{{ item.sentAt.replace('T', ' ').slice(0, 16)
          }}<text v-if="!item.readAt && item.status === 'PENDING'"> · 未读</text></text
        >
        <text v-if="item.coachNote" class="push-note">{{ item.coachNote }}</text>
        <button class="detail-button" :disabled="busy === item.id" @click="toggle(item)">
          {{ expanded === item.id ? '收起方案' : '查看方案' }}
        </button>
        <view v-if="expanded === item.id && details[item.id]" class="push-detail">
          <view
            v-for="(action, index) in details[item.id].actions"
            :key="action.actionId"
            class="push-action"
            ><view
              ><text class="action-name">{{ index + 1 }}. {{ action.actionName }}</text
              ><text class="push-date"
                >{{ action.targetMuscle }} / {{ action.equipment || '自重' }}</text
              ></view
            ><text>{{ action.sets }} 组 × {{ action.reps }} 次</text></view
          >
          <template v-if="item.status === 'PENDING'"
            ><text class="decision-note">采纳后将设为当前训练计划，原有个人计划仍会保留。</text
            ><textarea
              v-model="reasons[item.id]"
              class="reason-input app-input"
              maxlength="500"
              placeholder="拒绝原因（可选），例如训练时间或器械不合适"
              :aria-label="'拒绝' + item.planName + '的原因'"
            /><view class="decision-actions"
              ><button class="reject-button" :disabled="busy !== null" @click="decide(item, false)">
                拒绝</button
              ><button
                class="primary-button accept-button"
                :disabled="busy !== null"
                @click="decide(item, true)"
              >
                {{ busy === item.id ? '正在处理…' : '采纳并应用' }}
              </button></view
            ></template
          >
          <text v-else-if="item.status === 'ACCEPTED'" class="decision-note"
            >已保存为你的个人计划，可在计划页和今日训练中查看。</text
          >
          <text v-else-if="item.rejectReason" class="decision-note"
            >拒绝原因：{{ item.rejectReason }}</text
          >
        </view>
      </AppCard></view
    >
    <button
      v-if="items.length < total"
      class="detail-button load-more"
      :disabled="loading"
      @click="load(true)"
    >
      {{ loading ? '正在读取…' : '加载更多消息' }}
    </button>
  </AppPage>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import AppBackButton from '../../components/ui/AppBackButton.vue'
import AppPage from '../../components/ui/AppPage.vue'
import AppCard from '../../components/ui/AppCard.vue'
import {
  getPushList,
  getPushDetail,
  markPushRead,
  acceptPush,
  rejectPush,
  pushStatus,
  type PushMessage
} from '../../api/push'
import { getMe } from '../../api/user'
import { useUserStore } from '../../store/user'
const goMine = () => uni.redirectTo({ url: '/pages/mine/index' })
const user = useUserStore(),
  items = ref<PushMessage[]>([]),
  details = ref<Record<number, PushMessage>>({}),
  reasons = ref<Record<number, string>>({}),
  unread = ref(0),
  total = ref(0),
  page = ref(1),
  loading = ref(false),
  error = ref(''),
  expanded = ref<number | null>(null),
  busy = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | undefined
function stop() {
  if (timer) clearInterval(timer)
  timer = undefined
}
onShow(() => {
  stop()
  if (!user.profile) {
    uni.redirectTo({ url: '/pages/login/login' })
    return
  }
  if (user.profile.role !== 'MEMBER') {
    error.value = '教练消息仅供会员查看'
    return
  }
  void load(false)
  timer = setInterval(() => {
    if (busy.value === null && expanded.value === null && page.value === 1) void load(false)
  }, 30000)
})
onHide(stop)
onUnload(stop)
async function load(more = false) {
  if (loading.value || !user.profile || user.profile.role !== 'MEMBER') return
  loading.value = true
  error.value = ''
  try {
    const result = await getPushList(more ? page.value + 1 : 1)
    page.value = result.page
    items.value = more ? [...items.value, ...result.items] : result.items
    unread.value = result.unreadCount
    total.value = result.total
  } catch (e) {
    error.value = e instanceof Error ? e.message : '消息加载失败，请重试'
  } finally {
    loading.value = false
  }
}
async function toggle(item: PushMessage) {
  if (expanded.value === item.id) {
    expanded.value = null
    return
  }
  busy.value = item.id
  try {
    details.value[item.id] = await getPushDetail(item.id)
    await markPushRead(item.id)
    item.readAt = item.readAt || new Date().toISOString()
    expanded.value = item.id
    await load(false)
  } catch (e) {
    uni.showToast({ title: e instanceof Error ? e.message : '方案读取失败', icon: 'none' })
  } finally {
    busy.value = null
  }
}
function goHome() {
  uni.redirectTo({ url: '/pages/index/index' })
}
function decide(item: PushMessage, accept: boolean) {
  if (busy.value !== null) return
  uni.showModal({
    title: accept ? '采纳教练计划？' : '拒绝这份计划？',
    content: accept
      ? '采纳后将切换今日训练计划，原有个人计划仍会保留。'
      : '拒绝后保留你当前的训练计划，教练将看到处理结果。',
    confirmText: accept ? '确认采纳' : '确认拒绝',
    fail: () => uni.showToast({ title: '无法打开确认框，请重试', icon: 'none' }),
    success: async (result) => {
      if (!result.confirm || busy.value !== null) return
      busy.value = item.id
      try {
        if (accept) {
          await acceptPush(item.id)
          user.setProfile(await getMe())
        } else await rejectPush(item.id, reasons.value[item.id] || '')
        uni.showToast({ title: accept ? '计划已采纳' : '计划已拒绝', icon: 'success' })
        await load(false)
      } catch (e) {
        uni.showToast({
          title: e instanceof Error ? e.message : '处理失败，请刷新重试',
          icon: 'none'
        })
        await load(false)
      } finally {
        busy.value = null
      }
    }
  })
}
</script>
<style scoped>
.inbox-tools {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 22px;
}
.subtle-button {
  margin: 0;
  padding: 8px 12px;
  min-height: 44px;
  color: var(--color-muted);
  background: var(--color-surface);
  font-size: 13px;
}
.inbox-message {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.push-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.push-card {
  padding: 22px 20px;
}
.push-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  color: var(--color-muted);
  font-size: 12px;
}
.status {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--color-surface-hover);
  color: var(--color-text);
}
.status.accepted {
  color: var(--color-accent);
  background: var(--color-accent-wash);
}
.push-name {
  display: block;
  font-size: 21px;
  font-weight: 650;
  line-height: 1.4;
  margin-top: 15px;
  overflow-wrap: anywhere;
}
.push-date {
  display: block;
  font-size: 12px;
  color: var(--color-muted);
  margin-top: 6px;
  line-height: 1.6;
}
.push-note {
  display: block;
  margin: 16px 0;
  color: var(--color-text);
  font-size: 14px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.detail-button {
  margin: 0;
  width: 100%;
  min-height: 44px;
  padding: 8px 14px;
  background: var(--color-surface-hover);
  border: 1px solid var(--color-edge);
  border-radius: 12px;
  color: var(--color-text);
  font-size: 14px;
}
.push-detail {
  margin-top: 18px;
}
.push-action {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 15px 0;
  border-bottom: 1px solid var(--color-edge);
  font-size: 13px;
}
.push-action > view {
  min-width: 0;
  flex: 1;
}
.action-name {
  display: block;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.decision-note {
  display: block;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.8;
  margin-top: 18px;
}
.reason-input {
  box-sizing: border-box;
  margin-top: 14px;
  min-height: 96px;
  height: 96px;
  width: 100%;
  font-size: 13px;
  padding: 12px;
}
.decision-actions {
  display: flex;
  gap: 12px;
  margin-top: 16px;
}
.reject-button {
  flex: 1;
  min-height: 48px;
  border-radius: var(--radius-pill);
  background: var(--color-surface-hover);
  color: var(--color-text);
  font-size: 14px;
}
.accept-button {
  flex: 2;
  min-height: 48px;
  font-size: 14px;
}
.load-more {
  margin-top: 22px;
}
</style>
