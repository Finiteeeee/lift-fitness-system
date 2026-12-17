export interface PerformanceOption {
  actionId: number
  name: string
  mode: string
}
export interface PerformancePoint {
  sessionId: number
  completedAt: string
  weight: number
  reps: number
  durationSeconds: number | null
  completedSets: number
}
export interface Performance {
  latest: PerformancePoint | null
  previous: PerformancePoint | null
  best: PerformancePoint | null
  history: PerformancePoint[]
}
