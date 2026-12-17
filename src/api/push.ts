import { request } from '../utils/request'
import type { PlanActionDetail } from './plan'
export interface PushMessage {
  id: number
  memberId: number
  coachName: string
  planName: string
  status: string
  coachNote: string
  rejectReason: string
  acceptedPlanId: number | null
  sentAt: string
  readAt: string | null
  actions: PlanActionDetail[]
}
export interface PushPage {
  items: PushMessage[]
  total: number
  unreadCount: number
  page: number
  pageSize: number
}
export const getPushList = (page = 1) => request<PushPage>('/api/push/list', { data: { page } })
export const getPushDetail = (id: number) => request<PushMessage>(`/api/push/detail/${id}`)
export const markPushRead = (id: number) =>
  request<void>(`/api/push/read/${id}`, { method: 'POST' })
export const getPushUnreadCount = () => request<number>('/api/push/unread-count')
export const acceptPush = (id: number) =>
  request<PushMessage>(`/api/push/accept/${id}`, { method: 'POST' })
export const rejectPush = (id: number, reason: string) =>
  request<PushMessage>(`/api/push/reject/${id}`, { method: 'POST', data: { reason } })
export const pushStatus: Record<string, string> = {
  PENDING: '待处理',
  ACCEPTED: '已采纳',
  REJECTED: '已拒绝',
  CANCELLED: '已撤回',
  EXPIRED: '已过期'
}
