import { request, type Profile } from './request'
export interface Member {
  id: number
  username: string
  realName: string | null
  goal: string
  status: number
  activePlanId: number | null
  lastTrainDate: string | null
  trainingDays7: number
}
export interface TrainingRecord {
  id: number
  actionName: string
  weight: number
  reps: number
  sets: number
  trainDate: string
  recordMode?: string
  durationSeconds?: number
}
export interface Detail {
  profile: Profile
  fitnessLevel: string
  weeklyTrainingDays: number | null
  availableEquipment: string | null
  trainingLimitations: string | null
  trainingPhase: string | null
  records: TrainingRecord[]
}
export interface Dashboard {
  totalMembers: number
  activeMembers7: number
  pendingPushes: number
  accepted30: number
  rejected30: number
  followUps: Member[]
  activity: { date: string; members: number }[]
}
export interface Action {
  id: number
  name: string
  targetMuscle: string
  equipment: string
  difficulty: string
}
export interface PlanAction {
  actionId: number
  sets: number
  reps: number
  sortOrder: number
  actionName?: string
}
export interface Push {
  id: number
  memberId: number
  memberName: string
  coachName: string
  planName: string
  status: string
  coachNote: string
  rejectReason: string
  sentAt: string
  readAt: string | null
  respondedAt: string | null
  acceptedPlanId: number | null
  actions: PlanAction[]
}
export interface PushPage {
  items: Push[]
  total: number
  unreadCount: number
  page: number
  pageSize: number
}
export const getDashboard = () => request<Dashboard>('/api/coach/dashboard')
export const getMembers = () => request<Member[]>('/api/coach/members')
export const getMember = (id: number) => request<Detail>(`/api/coach/member/${id}`)
export const getActions = () => request<Action[]>('/api/action/list')
export const pushPlan = (body: {
  recommendationId?: number
  memberId: number
  planName: string
  coachNote: string
  actions: PlanAction[]
}) => request<Push>('/api/coach/push', body)
export const getHistory = (page = 1) => request<PushPage>(`/api/coach/push/history?page=${page}`)
export const statusText: Record<string, string> = {
  PENDING: '待处理',
  ACCEPTED: '已采纳',
  REJECTED: '已拒绝',
  CANCELLED: '已撤回',
  EXPIRED: '已过期'
}
