import { request } from '../utils/request'
export interface TrainingProfile {
  goal: string
  fitnessLevel: string
  weeklyTrainingDays: number | null
  availableEquipment: string
  trainingLimitations: string
}
export interface ProfileOptions {
  goals: string[]
  levels: { value: string; label: string }[]
  weeklyDays: number[]
  equipmentGroups: { label: string; items: string[] }[]
  equipmentPresets: { label: string; items: string[] }[]
  limitationParts: string[]
}
export const getProfileOptions = () => request<ProfileOptions>('/api/profile/options')
export function getTrainingProfile() {
  return request<TrainingProfile>('/api/profile')
}
export function saveTrainingProfile(data: TrainingProfile) {
  return request<TrainingProfile>('/api/profile', { method: 'POST', data })
}
