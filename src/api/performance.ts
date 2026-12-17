import { request } from '../utils/request'
import type { PerformanceOption, Performance } from '../types/performance'
export type { PerformanceOption, PerformancePoint, Performance } from '../types/performance'
export const getPerformanceOptions = () => request<PerformanceOption[]>('/api/stats/actions')
export const getPerformance = (o: PerformanceOption) =>
  request<Performance>(`/api/stats/action/${o.actionId}?mode=${o.mode}`)
