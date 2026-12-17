import test from 'node:test'
import assert from 'node:assert/strict'
import { resultText, comparison } from '../src/utils/performance.js'
test('performance compares actual paired reps, keeps units and never declares regression from changed load', () => {
  assert.equal(resultText({ weight: 60, reps: 8 }, 'WEIGHT_REPS'), '60 kg × 8 次')
  assert.match(
    comparison({ weight: 60, reps: 10 }, { weight: 60, reps: 8 }, 'WEIGHT_REPS'),
    /相同重量.*\+2 次/
  )
  assert.match(
    comparison({ weight: 65, reps: 6 }, { weight: 60, reps: 8 }, 'WEIGHT_REPS'),
    /负荷不同/
  )
  assert.equal(resultText({ durationSeconds: 90 }, 'DURATION'), '90 秒')
  assert.equal(resultText({ reps: 15 }, 'REPS_ONLY'), '15 次')
  assert.match(comparison(null, null, 'WEIGHT_REPS'), /再完成一次/)
})
