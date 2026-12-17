import { request } from '../utils/request'

export interface PlanActionInput {
  actionId: number
  sets: number
  reps: number
  sortOrder: number
}

export interface TrainingPlan {
  id: number
  userId: number
  planName: string
  createTime: string
  source?: 'DIY' | 'RULE' | 'COACH'
}

export interface PlanActionDetail extends PlanActionInput {
  actionName: string
  targetMuscle: string
  equipment: string
  difficulty: string
  description: string
  recordMode?: 'WEIGHT_REPS' | 'REPS_ONLY' | 'DURATION'
}

export interface TrainingPlanDetail extends TrainingPlan {
  actions: PlanActionDetail[]
}

export interface CreatePlanPayload {
  planName: string
  actions: PlanActionInput[]
}

export function createPlan(payload: CreatePlanPayload) {
  return request<TrainingPlan>('/api/plan/create', {
    method: 'POST',
    data: { planName: payload.planName, actions: payload.actions }
  })
}

export function getPlanList() {
  return request<TrainingPlan[]>('/api/plan/list')
}

export function updatePlan(planId: number, payload: CreatePlanPayload) {
  return request<TrainingPlan>(`/api/plan/update/${planId}`, {
    method: 'POST',
    data: { ...payload }
  })
}

export const getCurrentPlan = () => request<TrainingPlanDetail | null>('/api/plan/current')
export const setCurrentPlan = (planId: number) =>
  request<void>(`/api/plan/current/${planId}`, { method: 'POST' })
export const addCurrentPlanAction = (data: {
  expectedPlanId: number
  actionId: number
  sets: number
  reps: number
}) =>
  request<{ planId: number; added: boolean }>('/api/plan/current/actions', {
    method: 'POST',
    data: { ...data }
  })

export function getPlanDetail(planId: number) {
  return request<TrainingPlanDetail>(`/api/plan/detail/${planId}`)
}
