import { request } from './request'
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
  setRecords?: {
    clientSetId: string
    setNumber: number
    recordMode: string
    weight: number | null
    reps: number | null
    durationSeconds: number | null
  }[]
}
export interface WorkoutDetail {
  session: WorkoutHistoryItem
  records: WorkoutRecord[]
}
export const getMemberWorkouts = (memberId: number, page = 1) =>
  request<WorkoutHistoryPage>(`/api/coach/member/${memberId}/workouts?page=${page}&pageSize=10`)
export const getMemberWorkout = (memberId: number, sessionId: number) =>
  request<WorkoutDetail>(`/api/coach/member/${memberId}/workout/${sessionId}`)
