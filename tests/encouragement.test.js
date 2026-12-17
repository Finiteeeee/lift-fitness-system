import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyEncouragement } from '../src/utils/daily-encouragement.js'
test('daily encouragement remains stable on refresh and changes on consecutive days', () => {
  assert.equal(dailyEncouragement('2026-10-31'), dailyEncouragement('2026-10-31'))
  assert.notEqual(dailyEncouragement('2026-10-31'), dailyEncouragement('2026-11-01'))
  assert.ok(dailyEncouragement('2026-10-31').length > 5)
})
