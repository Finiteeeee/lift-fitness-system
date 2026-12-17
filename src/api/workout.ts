import { request } from '../utils/request'
import type { RecordEntryInput } from './record'
export interface WorkoutSession {
  id: number
  status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
  version: number
  completionType?: 'FULL' | 'PARTIAL'
  completedSets?: number
  plannedSets?: number
}
export function startWorkout(planId: number, requestId: string) {
  return request<WorkoutSession>('/api/workout/start', {
    method: 'POST',
    data: { planId, requestId, resume: true }
  })
}
export function completeWorkoutSession(sessionId: number, records: RecordEntryInput[]) {
  return request<WorkoutSession>('/api/workout/complete', {
    method: 'POST',
    data: { sessionId, records }
  })
}

export interface WorkoutHistoryItem {
  id: number
  planId: number | null
  planName: string
  startedAt: string
  completedAt: string
  actionCount: number
  totalVolume: number
  snapshotAvailable: boolean
  completionType?: string
  completedSets?: number
  plannedSets?: number
  recordFormat?: string
}
export interface WorkoutHistoryPage {
  items: WorkoutHistoryItem[]
  total: number
  page: number
  pageSize: number
}
export interface WorkoutRecord {
  actionId: number
  actionName: string
  targetMuscle: string | null
  equipment: string | null
  weight: number
  reps: number
  sets: number
  volume: number
  plannedSets: number | null
  plannedReps: number | null
  setRecords?: WorkoutSet[]
}
export interface WorkoutDetail {
  session: WorkoutHistoryItem
  records: WorkoutRecord[]
}
export const getWorkoutHistory = (page = 1) =>
  request<WorkoutHistoryPage>(`/api/workout/history?page=${page}&pageSize=10`)
export const getWorkoutDetail = (sessionId: number) =>
  request<WorkoutDetail>(`/api/workout/detail/${sessionId}`)

export interface WorkoutSet {
  clientSetId: string
  actionId: number
  setNumber: number
  recordMode: 'WEIGHT_REPS' | 'REPS_ONLY' | 'DURATION'
  weight: number | null
  reps: number | null
  durationSeconds: number | null
  completed: boolean
}
export interface WorkoutSave {
  sessionId: number
  version: number
  requestId: string
  finish: boolean
  sets: WorkoutSet[]
}
export interface WorkoutState {
  session: WorkoutSession
  plan: import('./plan').TrainingPlanDetail
  sets: WorkoutSet[]
}
export interface TodayWorkout {
  date: string
  full: boolean
  partial: boolean
  sessionId: number | null
  completedSets: number
  plannedSets: number
  draftId: number | null
}
export const getWorkoutState = (id: number) => request<WorkoutState>(`/api/workout/state/${id}`)
export const getLastSets = (actionId: number) =>
  request<WorkoutSet[]>(`/api/workout/last-sets?actionId=${actionId}`)
export const saveWorkout = (data: WorkoutSave) =>
  request<WorkoutSession>('/api/workout/save', { method: 'POST', data: { ...data } })
export const cancelWorkout = (sessionId: number, version: number) =>
  request<WorkoutSession>('/api/workout/cancel', { method: 'POST', data: { sessionId, version } })
export const getTodayWorkout = (planId: number) =>
  request<TodayWorkout>(`/api/workout/today?planId=${planId}`)
