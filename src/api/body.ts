import { request } from '../utils/request'
export interface BodyRecord {
  id: number
  measuredOn: string
  weight: number
  bodyFat: number | null
  waist: number | null
  version: number
}
export interface BodyDashboard {
  latest: BodyRecord | null
  records: BodyRecord[]
  days: number
}
export const getBody = (days = 90) => request<BodyDashboard>(`/api/body?days=${days}`)
export const saveBody = (data: Omit<BodyRecord, 'id'>) =>
  request<BodyRecord>('/api/body/save', { method: 'POST', data })
