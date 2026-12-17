import test from 'node:test'
import assert from 'node:assert/strict'
import { bodyTrend, bodyChange, bodyLines } from '../src/utils/body-trend.js'
const records = [
  { measuredOn: '2026-10-01', weight: 72, bodyFat: 20, waist: 82 },
  { measuredOn: '2026-10-02', weight: 71.5, bodyFat: null, waist: null },
  { measuredOn: '2026-10-11', weight: 71, bodyFat: 18.5, waist: 80 }
]
test('body metrics ignore missing values and express body-fat change as percentage points', () => {
  const fat = bodyTrend(records, 'bodyFat')
  assert.equal(fat.count, 2)
  assert.equal(fat.delta, -1.5)
  assert.match(bodyChange(fat, 'bodyFat'), /-1.50 个百分点/)
  assert.equal(fat.points[1].value, null)
  assert.equal(bodyLines(fat).segments.length, 0)
  assert.equal(bodyTrend(records, 'waist').delta, -2)
})
test('line geometry preserves calendar spacing and never mutates records', () => {
  const reversed = [...records].reverse(),
    model = bodyTrend(reversed, 'weight'),
    geometry = bodyLines(model)
  assert.equal(reversed[0].measuredOn, '2026-10-11')
  assert.equal(geometry.segments.length, 2)
  assert.ok(
    Math.abs(
      (geometry.dots[1].x - geometry.dots[0].x) / (geometry.dots[2].x - geometry.dots[0].x) - 0.1
    ) < 0.0001
  )
  for (const dot of geometry.dots) assert.ok(dot.y >= 16 && dot.y <= 144)
})
test('empty and one-point trends do not fabricate a delta or a connecting line', () => {
  for (const records of [
    [],
    [{ measuredOn: '2026-10-01', weight: 72, bodyFat: null, waist: null }]
  ]) {
    const model = bodyTrend(records, 'weight')
    assert.equal(model.delta, null)
    assert.equal(bodyLines(model).segments.length, 0)
    assert.match(bodyChange(model, 'weight'), /至少两次/)
  }
  const missing = bodyTrend(
    records.map((r) => ({ ...r, bodyFat: null })),
    'bodyFat'
  )
  assert.equal(missing.latest, null)
  assert.equal(bodyLines(missing).dots.length, 0)
})
test('constant values stay finite and optional blanks never become zero', () => {
  const model = bodyTrend(
    records.map((r) => ({ ...r, weight: 72 })),
    'weight'
  )
  assert.equal(model.delta, 0)
  assert.ok(model.max > model.min)
  assert.ok(bodyLines(model).dots.every((p) => Number.isFinite(p.y)))
  assert.equal(
    bodyTrend([{ measuredOn: '2026-10-01', weight: 72, bodyFat: '', waist: 'bad' }], 'bodyFat')
      .count,
    0
  )
})
