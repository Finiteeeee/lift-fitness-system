import { request } from './request'
export interface TrainingStats {
  trainingDays: number
  completedSessions: number
  totalVolume: number
  legacyRecords: number
  trend: { date: string; volume: number; sessions?: number }[]
}
export interface CoachStats {
  summary: TrainingStats
  ranking: {
    memberId: number
    username: string
    trainingDays7: number
    completedSessions7: number
    volume7: number
  }[]
}
export const getCoachStats = () => request<CoachStats>('/api/coach/stats')
