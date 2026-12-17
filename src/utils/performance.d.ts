interface Point {
  weight: number
  reps: number
  durationSeconds: number | null
}
export function modeLabel(mode: string): string
export function resultText(point: Point | null, mode: string): string
export function comparison(latest: Point | null, previous: Point | null, mode: string): string
