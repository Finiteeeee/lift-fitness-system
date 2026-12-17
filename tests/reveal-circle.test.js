import test from 'node:test'
import assert from 'node:assert/strict'
import { revealCircle } from '../src/navigation/reveal-circle.js'

test('reveal circle covers every viewport corner from all navigation positions', () => {
  for (const [width, height] of [
    [390, 844],
    [480, 1024],
    [320, 568],
    [844, 390]
  ]) {
    for (const point of [
      { x: 80, y: height - 60 },
      { x: width - 80, y: height - 60 },
      { x: width / 2, y: height / 2 }
    ]) {
      const circle = revealCircle(width, height, point)
      for (const x of [0, width])
        for (const y of [0, height])
          assert.ok(circle.radius > Math.hypot(x - circle.x, y - circle.y))
    }
  }
})
test('reveal clamps offscreen taps, tolerates missing coordinates and rejects invalid viewports', () => {
  assert.deepEqual(revealCircle(390, 844, { x: -20, y: 1000 }), { x: 0, y: 844, radius: 931 })
  assert.equal(revealCircle(390, 844).x, 195)
  assert.equal(revealCircle(390, 844, { x: NaN }).y, 844)
  assert.throws(() => revealCircle(0, 844), RangeError)
  assert.throws(() => revealCircle(390, NaN), RangeError)
})
