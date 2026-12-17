import { request } from '../utils/request'
export interface TrainingStats {
  trainingDays: number
  completedSessions: number
  totalVolume: number
  legacyRecords: number
  trend: { date: string; volume: number; sessions?: number }[]
}
export function getMyStats() {
  return request<TrainingStats>('/api/stats/me')
}
