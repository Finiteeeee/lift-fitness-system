import { request } from './request'
export interface Recommendation {
  recommendationId: number
  ruleVersion: string
  planName: string
  reasons: string[]
  warnings: string[]
  actions: {
    actionId: number
    name: string
    sets: number
    reps: number
    sortOrder: number
    score: number
    reasons: string[]
  }[]
}
export const getRecommendation = (memberId: number) =>
  request<Recommendation>('/api/recommend/plan', { memberId })
