import { test } from 'node:test'
import assert from 'node:assert/strict'
import { secondsUntil } from '../src/utils/rest-timer.js'
test('rest deadline counts elapsed wall time rather than delivered interval ticks', () => {
  assert.equal(secondsUntil(61000, 1000), 60)
  assert.equal(secondsUntil(61000, 2200), 59)
  assert.equal(secondsUntil(61000, 56000), 5)
})
test('a timer resumed after a suspended callback is immediately overdue', () => {
  assert.equal(secondsUntil(61000, 66000), 0)
  assert.equal(secondsUntil(61000, 61000), 0)
  assert.equal(secondsUntil(61000, 60999), 1)
})
