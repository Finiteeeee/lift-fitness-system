import { request } from '../utils/request'

export interface FitnessAction {
  id: number
  name: string
  targetMuscle: string
  equipment: string
  difficulty: string
  description: string
  recordMode?: 'WEIGHT_REPS' | 'REPS_ONLY' | 'DURATION'
  catalogKey?: string
  secondaryMuscles?: string
  requiredEquipment?: string
}
export interface ActionGuide {
  action: FitnessAction
  steps: string[]
  tips: string
  illustrationPath: string | null
}
export const getActionDetail = (id: number) => request<ActionGuide>(`/api/action/detail/${id}`)

export function getActionList() {
  return request<FitnessAction[]>('/api/action/list')
}
