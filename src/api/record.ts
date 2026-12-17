import { request } from '../utils/request'

export interface LastTrainingRecord {
  weight: number
  reps: number
  sets: number
}

export interface RecordEntryInput {
  actionId: number
  weight: number
  reps: number
  sets: number
}

export interface SaveRecordBatchPayload {
  records: RecordEntryInput[]
}

export interface SaveRecordBatchResult {
  savedCount: number
  trainDate: string
}

export function getLastRecord(actionId: number) {
  return request<LastTrainingRecord | null>('/api/record/last', {
    data: { actionId }
  })
}

export function saveRecordBatch(payload: SaveRecordBatchPayload) {
  return request<SaveRecordBatchResult>('/api/record/save-batch', {
    method: 'POST',
    data: { records: payload.records }
  })
}
