export type BodyMetricKey = 'weight' | 'bodyFat' | 'waist'
export interface BodyMetric {
  key: BodyMetricKey
  label: string
  unit: string
  deltaUnit: string
}
export interface BodyRow {
  measuredOn: string
  weight: number
  bodyFat: number | null
  waist: number | null
}
export interface BodyPoint {
  date: string
  value: number | null
}
export interface BodyModel {
  points: BodyPoint[]
  first: BodyPoint | null
  latest: BodyPoint | null
  count: number
  delta: number | null
  min: number
  max: number
}
export const bodyMetrics: BodyMetric[]
export function bodyTrend(records: BodyRow[], key: BodyMetricKey): BodyModel
export function bodyChange(model: BodyModel, key: BodyMetricKey): string
export function bodyLines(model: BodyModel): {
  width: number
  dots: (BodyPoint & { index: number; x: number; y: number })[]
  segments: { x: number; y: number; length: number; angle: number }[]
}
